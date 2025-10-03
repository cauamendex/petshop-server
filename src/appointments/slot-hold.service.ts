import { Injectable, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { Appointment, AppointmentStatus, AppointmentType } from './entities/appointment.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';
import { Pet } from '../pets/entities/pet.entity';
import { PetSize } from '../common/enums/pet-size.enum';
import { Service } from '../services/entities/service.entity';
import { HoldSlotDto } from './dto/hold-slot.dto';
import { ConfirmationCodesService } from './confirmation-codes.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class SlotHoldService {
  private readonly HOLD_DURATION_MINUTES = 5;

  constructor(
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Pet)
    private petRepository: Repository<Pet>,
    @InjectRepository(Service)
    private serviceRepository: Repository<Service>,
    private confirmationCodesService: ConfirmationCodesService,
  ) {}

  async holdSlot(clientId: string, holdSlotDto: HoldSlotDto): Promise<{ appointment: Appointment; timeRemaining: number }> {
    const {
      appointmentDate,
      appointmentTime,
      durationMinutes,
      businessId,
      petIds,
      serviceIds,
      totalAmount,
      petId, // legacy
      serviceId // legacy
    } = holdSlotDto;

    // Suporte a ambos: novo formato (petIds) e legacy (petId)
    const finalPetIds = petIds && petIds.length > 0 ? petIds : (petId ? [petId] : []);
    const finalServiceIds = serviceIds && serviceIds.length > 0 ? serviceIds : (serviceId ? [serviceId] : []);
    
    if (finalPetIds.length === 0) {
      throw new BadRequestException('At least one pet must be provided');
    }

    if (finalServiceIds.length === 0) {
      throw new BadRequestException('At least one service must be provided');
    }

    // Validar se o negócio existe
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Validar se o cliente existe
    const client = await this.userRepository.findOne({
      where: { id: clientId },
    });
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    // Validar se todos os pets pertencem ao cliente
    const pets = await this.petRepository.find({
      where: finalPetIds.map(id => ({ id })),
      relations: ['owner'],
    });
    
    if (pets.length !== finalPetIds.length) {
      throw new NotFoundException('One or more pets not found');
    }
    
    // Check if all pets belong to the client
    const invalidPets = pets.filter(pet => pet.owner.id !== clientId);
    if (invalidPets.length > 0) {
      throw new BadRequestException('One or more pets do not belong to client');
    }

    // Validar se os serviços existem e pertencem ao negócio
    const uniqueServiceIds = [...new Set(finalServiceIds)]; // Remover duplicados
    const services = await this.serviceRepository.find({
      where: uniqueServiceIds.map(id => ({ id, businessId })),
    });
    
    if (services.length !== uniqueServiceIds.length) {
      throw new BadRequestException('One or more services not found or do not belong to this business');
    }

    // Limpar holds expirados antes de tentar criar novo
    await this.cleanupExpiredHolds();

    // Calcular tempo de expiração do hold
    const holdExpiresAt = new Date();
    holdExpiresAt.setMinutes(holdExpiresAt.getMinutes() + this.HOLD_DURATION_MINUTES);

    // Criar o appointment em estado de hold
    const appointment = new Appointment();
    
    // Parsing da data usando a mesma lógica do service existente
    const [year, month, day] = appointmentDate.split('-').map(Number);
    appointment.appointmentDate = new Date(year, month - 1, day);
    
    appointment.appointmentTime = appointmentTime;
    appointment.durationMinutes = durationMinutes;
    appointment.type = AppointmentType.CLIENT_REQUEST;
    appointment.status = AppointmentStatus.PENDING;
    appointment.totalAmount = totalAmount;
    appointment.businessId = businessId;
    appointment.clientId = clientId;
    
    // Campos legacy para compatibilidade (usar primeiro pet/serviço)
    appointment.petId = finalPetIds[0];
    appointment.serviceId = finalServiceIds[0];
    
    // Campos específicos do hold
    appointment.isHold = true;
    appointment.holdExpiresAt = holdExpiresAt;
    appointment.holdByClientId = clientId;

    try {
      // Primeiro salvar o appointment sem as relações
      const savedAppointment = await this.appointmentRepository.save(appointment);

      // Depois salvar as relações many-to-many explicitamente
      if (pets.length > 0) {
        await this.appointmentRepository
          .createQueryBuilder()
          .relation(Appointment, 'pets')
          .of(savedAppointment.id)
          .add(pets.map(pet => pet.id));
      }

      if (services.length > 0) {
        await this.appointmentRepository
          .createQueryBuilder()
          .relation(Appointment, 'services')
          .of(savedAppointment.id)
          .add(services.map(service => service.id));
      }
      
      // Recarregar o appointment com todas as relações necessárias
      const fullAppointment = await this.appointmentRepository.findOne({
        where: { id: savedAppointment.id },
        relations: [
          'business', 
          'business.services', 
          'business.services.prices',
          'pets', 
          'services', 
          'pet', 
          'service'
        ]
      });

      if (!fullAppointment) {
        throw new NotFoundException('Appointment not found after creation');
      }
      
      return {
        appointment: fullAppointment,
        timeRemaining: this.HOLD_DURATION_MINUTES * 60 // segundos restantes
      };
    } catch (error) {
      // Se houve erro de constraint de sobreposição, o slot não está mais disponível
      if (error.code === '23P01') { // Exclusion constraint violation
        throw new ConflictException('Este horário não está mais disponível. Por favor, selecione outro horário.');
      }
      throw error;
    }
  }

  async confirmPayment(clientId: string, appointmentId: string, paymentReference?: string, requiresTransport?: boolean): Promise<Appointment> {
    // Buscar o appointment que está em hold
    const appointment = await this.appointmentRepository.findOne({
      where: { 
        id: appointmentId, 
        clientId,
        isHold: true,
        status: AppointmentStatus.PENDING 
      },
      relations: [
        'business', 
        'business.services', 
        'business.services.prices',
        'pets', 
        'services', 
        'pet', 
        'service'
      ]
    });

    if (!appointment) {
      throw new NotFoundException('Hold não encontrado ou já expirado');
    }

    // Verificar se o hold ainda está válido
    if (appointment.holdExpiresAt && new Date() > appointment.holdExpiresAt) {
      // Remover o hold expirado
      await this.appointmentRepository.remove(appointment);
      throw new BadRequestException('O tempo para finalizar o pagamento expirou. Por favor, selecione o horário novamente.');
    }

    // Confirmar o pagamento
    appointment.isHold = false;
    appointment.holdExpiresAt = null;
    appointment.holdByClientId = null;
    appointment.status = AppointmentStatus.CONFIRMED;
    appointment.requiresTransport = requiresTransport || false;
    
    // Recalcular total se transporte foi adicionado
    if (requiresTransport) {
      // Buscar serviço TAXI_PET do business
      const taxiPetService = appointment.business.services?.find(service => service.category === 'TAXI_PET');
      
      if (taxiPetService && taxiPetService.prices && appointment.pets && appointment.pets.length > 0) {
        // Mapear tamanhos para encontrar o maior pet
        const sizeOrder = { [PetSize.SMALL]: 1, [PetSize.MEDIUM]: 2, [PetSize.LARGE]: 3 };
        
        // Encontrar o maior porte entre todos os pets
        const largestPet = appointment.pets.reduce((largest, pet) => {
          const currentSize = sizeOrder[pet.size] || 1;
          const largestSize = sizeOrder[largest.size] || 1;
          return currentSize > largestSize ? pet : largest;
        });
        
        // Encontrar o preço para o maior porte
        const priceForLargestPet = taxiPetService.prices.find(price => price.petSize === largestPet.size);
        
        if (priceForLargestPet) {
          // Adicionar preço do transporte ao total
          appointment.totalAmount = Number(appointment.totalAmount) + Number(priceForLargestPet.price);
        }
      }
    }
    
    if (paymentReference) {
      appointment.notes = appointment.notes ? 
        `${appointment.notes}\nRef. Pagamento: ${paymentReference}` : 
        `Ref. Pagamento: ${paymentReference}`;
    }

    const savedAppointment = await this.appointmentRepository.save(appointment);

    // Se requer transporte, gerar códigos de confirmação
    if (requiresTransport) {
      await this.confirmationCodesService.generateCodesForAppointment(appointmentId);
      
      // Recarregar o appointment com os códigos gerados e todas as relações
      const updatedAppointment = await this.appointmentRepository.findOne({
        where: { id: appointmentId },
        relations: [
          'business', 
          'business.services', 
          'business.services.prices',
          'pets', 
          'services', 
          'pet', 
          'service'
        ]
      });
      
      if (!updatedAppointment) {
        throw new NotFoundException('Appointment not found after generating codes');
      }
      
      return updatedAppointment;
    }

    // Recarregar appointment com todas as relações
    const fullAppointment = await this.appointmentRepository.findOne({
      where: { id: savedAppointment.id },
      relations: [
        'business', 
        'business.services', 
        'business.services.prices',
        'pets', 
        'services', 
        'pet', 
        'service'
      ]
    });

    return fullAppointment || savedAppointment;
  }

  async getTimeRemaining(clientId: string, appointmentId: string): Promise<{ timeRemaining: number; isExpired: boolean }> {
    const appointment = await this.appointmentRepository.findOne({
      where: { 
        id: appointmentId, 
        clientId,
        isHold: true 
      }
    });

    if (!appointment || !appointment.holdExpiresAt) {
      return { timeRemaining: 0, isExpired: true };
    }

    const now = new Date();
    const timeRemaining = Math.max(0, Math.floor((appointment.holdExpiresAt.getTime() - now.getTime()) / 1000));
    
    return { 
      timeRemaining, 
      isExpired: timeRemaining === 0 
    };
  }

  // Limpeza automática de holds expirados a cada minuto
  @Cron('*/1 * * * *') // A cada 1 minuto
  async cleanupExpiredHolds(): Promise<void> {
    const now = new Date();
    
    const expiredHolds = await this.appointmentRepository.find({
      where: {
        isHold: true,
        holdExpiresAt: LessThan(now)
      }
    });

    if (expiredHolds.length > 0) {
      await this.appointmentRepository.remove(expiredHolds);
      console.log(`Cleaned up ${expiredHolds.length} expired holds`);
    }
  }

  async releaseHold(clientId: string, appointmentId: string): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { 
        id: appointmentId, 
        clientId,
        isHold: true 
      }
    });

    if (appointment) {
      await this.appointmentRepository.remove(appointment);
    }
  }
} 