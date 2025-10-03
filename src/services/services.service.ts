import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Service } from './entities/service.entity';
import { ServicePrice } from './entities/service-price.entity';
import { Business } from '../businesses/entities/business.entity';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { ServiceCategory } from '../common/enums/service-category.enum';
import { RedisService } from '../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../redis/redis-keys.constants';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private serviceRepository: Repository<Service>,
    @InjectRepository(ServicePrice)
    private servicePriceRepository: Repository<ServicePrice>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    private redisService: RedisService,
  ) {}

  async findAll(): Promise<Service[]> {
    const cacheKey = 'cache:services:all';
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Service[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const services = await this.serviceRepository.find({
      relations: ['prices', 'business'],
      where: { isActive: true },
      order: { name: 'ASC' },
    });

    // Cache por 30 minutos
    await this.redisService.setJson(cacheKey, services, REDIS_TTL.CACHE_MEDIUM);
    
    return services;
  }

  async findOne(id: string): Promise<Service> {
    const cacheKey = `cache:service:${id}`;
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Service>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const service = await this.serviceRepository.findOne({
      where: { id },
      relations: ['prices', 'business'],
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Cache por 30 minutos
    await this.redisService.setJson(cacheKey, service, REDIS_TTL.CACHE_MEDIUM);

    return service;
  }

  async findByBusiness(businessId: string): Promise<Service[]> {
    const cacheKey = REDIS_KEYS.SERVICES_BY_BUSINESS(businessId);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Service[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const services = await this.serviceRepository.find({
      where: { businessId },
      relations: ['prices'],
      order: { name: 'ASC' },
    });

    // Cache por 30 minutos
    await this.redisService.setJson(cacheKey, services, REDIS_TTL.CACHE_MEDIUM);
    
    return services;
  }

  async create(businessId: string, createServiceDto: CreateServiceDto): Promise<Service> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Check if trying to create TAXI_PET service when one already exists
    if (createServiceDto.category === ServiceCategory.TAXI_PET) {
      const existingTaxiPetService = await this.serviceRepository.findOne({
        where: { 
          businessId,
          category: ServiceCategory.TAXI_PET,
          deletedAt: IsNull()
        },
      });

      if (existingTaxiPetService) {
        throw new BadRequestException('Você já possui um serviço de Taxi Pet. Apenas um serviço deste tipo é permitido por estabelecimento.');
      }
    }

    const service = this.serviceRepository.create({
      ...createServiceDto,
      businessId,
    });

    const savedService = await this.serviceRepository.save(service);

    // Create service prices
    const servicePrices = createServiceDto.prices.map(priceDto => 
      this.servicePriceRepository.create({
        ...priceDto,
        serviceId: savedService.id,
      })
    );

    await this.servicePriceRepository.save(servicePrices);

    // Invalidar caches relacionados
    await this.invalidateServiceCaches(businessId, savedService.id);

    const result = await this.findOne(savedService.id);
    if (!result) {
      throw new NotFoundException('Failed to create service');
    }
    return result;
  }

  async update(id: string, businessId: string, updateServiceDto: UpdateServiceDto): Promise<Service> {
    const service = await this.serviceRepository.findOne({
      where: { id, businessId, deletedAt: IsNull() },
      relations: ['prices'],
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Check if trying to change to TAXI_PET when another TAXI_PET service already exists
    if (updateServiceDto.category === ServiceCategory.TAXI_PET && service.category !== ServiceCategory.TAXI_PET) {
      const existingTaxiPetService = await this.serviceRepository.findOne({
        where: { 
          businessId,
          category: ServiceCategory.TAXI_PET,
          deletedAt: IsNull()
        },
      });

      if (existingTaxiPetService) {
        throw new BadRequestException('Você já possui um serviço de Taxi Pet. Apenas um serviço deste tipo é permitido por estabelecimento.');
      }
    }

    // Use a transaction to ensure data consistency
    return await this.serviceRepository.manager.transaction(async manager => {
      // Update service basic info (excluding prices)
      const { prices, ...serviceUpdateData } = updateServiceDto;
      if (Object.keys(serviceUpdateData).length > 0) {
        await manager.update(Service, { id }, serviceUpdateData);
      }

      // Update prices if provided
      if (prices !== undefined) {
        // Remove existing prices
        await manager.delete(ServicePrice, { serviceId: id });

        // Create new prices if any
        if (prices.length > 0) {
          const servicePrices = prices.map(priceDto => ({
            petSize: priceDto.petSize,
            price: priceDto.price,
            serviceId: id, // Explicitly set the serviceId
          }));

          await manager.insert(ServicePrice, servicePrices);
        }
      }

      // Return the updated service
      const result = await manager.findOne(Service, {
        where: { id, deletedAt: IsNull() },
        relations: ['business', 'prices'],
      });

      if (!result) {
        throw new NotFoundException('Service not found after update');
      }

      // Invalidar caches relacionados
      await this.invalidateServiceCaches(businessId, id);

      return result;
    });
  }

  async toggleStatus(id: string, businessId: string): Promise<Service> {
    const service = await this.serviceRepository.findOne({
      where: { id, businessId, deletedAt: IsNull() },
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    service.isActive = !service.isActive;
    await this.serviceRepository.save(service);

    // Invalidar caches relacionados
    await this.invalidateServiceCaches(businessId, id);

    const result = await this.findOne(id);
    if (!result) {
      throw new NotFoundException('Service not found after status update');
    }
    return result;
  }

  async delete(id: string, businessId: string): Promise<{ message: string }> {
    const service = await this.serviceRepository.findOne({
      where: { id, businessId, deletedAt: IsNull() },
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Soft delete: set deletedAt timestamp
    await this.serviceRepository.softDelete(id);

    // Invalidar caches relacionados
    await this.invalidateServiceCaches(businessId, id);

    return { message: 'Service deleted successfully' };
  }

  /**
   * Invalida todos os caches relacionados a serviços
   */
  private async invalidateServiceCaches(businessId: string, serviceId?: string): Promise<void> {
    try {
      const patterns = [
        REDIS_KEYS.SERVICES_BY_BUSINESS(businessId),
        'cache:services:all',
      ];
      
      if (serviceId) {
        patterns.push(`cache:service:${serviceId}`);
      }
      
      await this.redisService.del(...patterns);
    } catch (error) {
      console.error('Error invalidating service caches:', error);
      // Não falhar a operação se a invalidação do cache falhar
    }
  }
} 