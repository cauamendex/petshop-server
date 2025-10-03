import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Business } from './entities/business.entity';
import { BusinessOperatingHour } from './entities/business-operating-hour.entity';
import { Address } from '../address/entities/address.entity';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { UpdateOperatingHoursDto } from './dto/update-operating-hours.dto';
import { RedisService } from '../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../redis/redis-keys.constants';

export interface FindAllBusinessesParams {
  page: number;
  limit: number;
  search?: string;
  category?: string;
  userLat?: number;
  userLng?: number;
}

export interface PaginatedBusinessesResponse {
  businesses: Business[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

@Injectable()
export class BusinessesService {
  constructor(
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(BusinessOperatingHour)
    private operatingHourRepository: Repository<BusinessOperatingHour>,
    @InjectRepository(Address)
    private addressRepository: Repository<Address>,
    private redisService: RedisService,
  ) {}

  async findAll(
    params: FindAllBusinessesParams,
  ): Promise<PaginatedBusinessesResponse> {
    const { page = 1, limit = 10, search, category, userLat, userLng } = params;

    // Criar chave de cache baseada nos parâmetros de busca
    const searchKey = search
      ? search.toLowerCase().replace(/\s+/g, '_')
      : 'all';
    const categoryKey = category || 'all';
    const locationKey =
      userLat && userLng ? `${userLat}_${userLng}` : 'no_location';
    const cacheKey = REDIS_KEYS.SEARCH_RESULTS(
      `businesses_${searchKey}_${categoryKey}_${locationKey}`,
      `${page}_${limit}`,
    );

    // Tentar buscar do cache primeiro
    const cachedResult =
      await this.redisService.getJson<PaginatedBusinessesResponse>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const queryBuilder = this.businessRepository
      .createQueryBuilder('business')
      .leftJoinAndSelect('business.address', 'address')
      .leftJoinAndSelect('business.services', 'services')
      .leftJoinAndSelect('services.prices', 'prices')
      .leftJoinAndSelect('business.operatingHours', 'operatingHours');

    // Apply search conditions
    if (search) {
      queryBuilder.where(
        'LOWER(business.name) LIKE LOWER(:search) OR LOWER(address.street) LIKE LOWER(:search) OR LOWER(address.neighborhood) LIKE LOWER(:search) OR LOWER(address.city) LIKE LOWER(:search)',
        { search: `%${search}%` },
      );
    }

    // Apply category filter
    if (category) {
      queryBuilder.andWhere('services.category = :category', { category });
    }

    // Calculate distance if user coordinates are provided
    if (userLat && userLng) {
      // Fórmula de Haversine para calcular distância em km - COM UM ALIAS ESPECÍFICO
      queryBuilder.addSelect(
        `
        (6371 * acos(
          cos(radians(:userLat)) * 
          cos(radians(address.latitude)) * 
          cos(radians(address.longitude) - radians(:userLng)) + 
          sin(radians(:userLat)) * 
          sin(radians(address.latitude))
        ))`,
        'calculated_distance', // Nome único para evitar conflitos
      );

      queryBuilder.setParameter('userLat', userLat);
      queryBuilder.setParameter('userLng', userLng);

      // Limitar a distância máxima a 10km
      queryBuilder.andWhere(`
        (6371 * acos(
          cos(radians(:userLat)) * 
          cos(radians(address.latitude)) * 
          cos(radians(address.longitude) - radians(:userLng)) + 
          sin(radians(:userLat)) * 
          sin(radians(address.latitude))
        )) <= 10
      `);

      // Apenas incluir estabelecimentos com coordenadas válidas
      queryBuilder.andWhere(
        'address.latitude IS NOT NULL AND address.longitude IS NOT NULL',
      );

      // Ordenar por distância (mais próximos primeiro)
      queryBuilder.orderBy('calculated_distance', 'ASC');
    } else {
      // Ordenação padrão se não houver coordenadas do usuário
      queryBuilder.orderBy('business.name', 'ASC');
    }

    // Paginação
    const [results, totalItems] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // Importante: Acessar a distância calculada dos resultados brutos
    const rawResults = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getRawAndEntities();

    // Processar os resultados para incluir a distância formatada
    const businesses = results.map((business, index) => {
      // Obter a distância do resultado bruto que corresponde a esta entidade
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const rawResult = rawResults.raw[index];

      // Acessar o campo com o nome específico
      const distance =
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        rawResult && rawResult.calculated_distance
          ? // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-member-access
            parseFloat(rawResult.calculated_distance)
          : null;

      // Formatando a distância para exibição
      let formattedDistance: string | null = null;
      if (distance !== null && !isNaN(distance)) {
        if (distance < 1) {
          formattedDistance = `${Math.round(distance * 1000)}m`;
        } else {
          formattedDistance = `${distance.toFixed(1)} km`;
        }
      }

      // Criar um novo objeto para incluir a distância formatada
      return {
        ...business,
        distance: formattedDistance,
      };
    });

    const totalPages = Math.ceil(totalItems / limit);

    const response = {
      businesses,
      pagination: {
        totalItems,
        totalPages,
        currentPage: page,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // Cache resultado por um período curto (30 segundos)
    await this.redisService.setJson(cacheKey, response, 30);

    return response;
  }

  async findOne(id: string): Promise<Business | null> {
    const cacheKey = REDIS_KEYS.BUSINESS_PROFILE(id);

    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Business>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const business = await this.businessRepository.findOne({
      where: { id },
      relations: ['address', 'services', 'services.prices', 'operatingHours'],
    });

    if (business) {
      // Cache o profile por 30 minutos
      await this.redisService.setJson(
        cacheKey,
        business,
        REDIS_TTL.CACHE_MEDIUM,
      );
    }

    return business;
  }

  async update(
    id: string,
    updateBusinessDto: UpdateBusinessDto,
  ): Promise<Business> {
    const { address, ...businessData } = updateBusinessDto;

    // Atualizar dados básicos do business
    if (Object.keys(businessData).length > 0) {
      await this.businessRepository.update(id, businessData);
    }

    // Atualizar endereço se fornecido
    if (address) {
      const business = await this.businessRepository.findOne({
        where: { id },
        relations: ['address'],
      });

      if (!business) {
        throw new Error('Business not found');
      }

      if (business.address) {
        // Atualizar endereço existente
        await this.addressRepository.update(business.address.id, {
          name: business.name, // Nome do business como nome do endereço
          ...address,
        });
      } else {
        // Criar novo endereço
        const newAddress = this.addressRepository.create({
          name: business.name,
          ...address,
        });
        const savedAddress = await this.addressRepository.save(newAddress);

        // Associar endereço ao business
        await this.businessRepository.update(id, { address: savedAddress });
      }
    }

    // Invalidar caches relacionados
    await this.invalidateBusinessCaches(id);

    const updatedBusiness = await this.findOne(id);

    if (!updatedBusiness) {
      throw new Error('Business not found');
    }

    return updatedBusiness;
  }

  async updateOperatingHours(
    businessId: string,
    updateOperatingHoursDto: UpdateOperatingHoursDto,
  ): Promise<Business> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['operatingHours'],
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Remove existing operating hours
    if (business.operatingHours && business.operatingHours.length > 0) {
      await this.operatingHourRepository.remove(business.operatingHours);
    }

    // Create new operating hours
    const operatingHours = updateOperatingHoursDto.operatingHours.map((hour) =>
      this.operatingHourRepository.create({
        ...hour,
        business,
      }),
    );

    await this.operatingHourRepository.save(operatingHours);

    // Invalidar caches relacionados
    await this.invalidateBusinessCaches(businessId);

    // Return updated business with operating hours
    const updatedBusiness = await this.findOne(businessId);
    if (!updatedBusiness) {
      throw new NotFoundException('Business not found after update');
    }
    return updatedBusiness;
  }

  async activateBusiness(businessId: string): Promise<Business> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Activate the business and mark onboarding as completed
    business.isActive = true;
    business.onboardingCompleted = true;
    await this.businessRepository.save(business);

    // Invalidar caches relacionados
    await this.invalidateBusinessCaches(businessId);

    const updatedBusiness = await this.findOne(businessId);
    if (!updatedBusiness) {
      throw new NotFoundException('Business not found after activation');
    }
    return updatedBusiness;
  }

  async deactivateBusiness(businessId: string): Promise<Business> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Deactivate the business
    business.isActive = false;
    await this.businessRepository.save(business);

    // Invalidar caches relacionados
    await this.invalidateBusinessCaches(businessId);

    const updatedBusiness = await this.findOne(businessId);
    if (!updatedBusiness) {
      throw new NotFoundException('Business not found after deactivation');
    }
    return updatedBusiness;
  }

  /**
   * Invalida todos os caches relacionados a um business
   */
  private async invalidateBusinessCaches(businessId: string): Promise<void> {
    try {
      const patterns = [
        `cache:business:${businessId}`,
        `search:businesses_*`, // Invalidar todas as buscas de businesses
        `cache:services:business:${businessId}`,
      ];

      for (const pattern of patterns) {
        if (pattern.includes('*')) {
          const keys = await this.redisService.keys(pattern);
          if (keys.length > 0) {
            await this.redisService.del(...keys);
          }
        } else {
          await this.redisService.del(pattern);
        }
      }
    } catch (error) {
      console.error('Error invalidating business caches:', error);
      // Não falhar a operação se a invalidação do cache falhar
    }
  }

  async updateBusinessLogo(
    businessId: string,
    logoUrl: string | null,
  ): Promise<Business> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Atualizar apenas o campo logo (converte null para undefined para o TypeORM)
    await this.businessRepository.update(businessId, {
      logo: logoUrl ?? undefined,
    });

    // Invalidar cache
    await this.invalidateBusinessCaches(businessId);

    // Retornar business atualizado
    const updatedBusiness = await this.businessRepository.findOne({
      where: { id: businessId },
      relations: ['address', 'services', 'operatingHours', 'breakTimes'],
    });

    if (!updatedBusiness) {
      throw new NotFoundException('Business not found after update');
    }

    return updatedBusiness;
  }
}
