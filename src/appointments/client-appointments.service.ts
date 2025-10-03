import { Injectable, NotFoundException, BadRequestException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Appointment, AppointmentStatus, AppointmentType, PaymentStatus } from './entities/appointment.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';
import { Pet } from '../pets/entities/pet.entity';
import { Service } from '../services/entities/service.entity';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { BusinessOperatingHour, DayOfWeek } from '../businesses/entities/business-operating-hour.entity';
import { BusinessBreakTime } from '../businesses/entities/business-break-time.entity';
import { ConfirmationCodesService } from './confirmation-codes.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RedisService } from '../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../redis/redis-keys.constants';

@Injectable()
export class ClientAppointmentsService {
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
    @InjectRepository(BusinessOperatingHour)
    private operatingHourRepository: Repository<BusinessOperatingHour>,
    @InjectRepository(BusinessBreakTime)
    private breakTimeRepository: Repository<BusinessBreakTime>,
    private confirmationCodesService: ConfirmationCodesService,
    @Inject(forwardRef(() => NotificationsService))
    private notificationsService: NotificationsService,
    private redisService: RedisService,
  ) {}

  async createAppointment(clientId: string, createAppointmentDto: CreateAppointmentDto): Promise<Appointment> {
    const {
      appointmentDate,
      appointmentTime,
      durationMinutes,
      businessId,
      petIds,
      serviceIds,
      totalAmount,
      notes,
      paymentStatus,
      requiresTransport,
      petId // legacy
    } = createAppointmentDto;

    // Suporte a ambos: novo formato (petIds) e legacy (petId)
    const finalPetIds = petIds && petIds.length > 0 ? petIds : (petId ? [petId] : []);
    
    if (finalPetIds.length === 0) {
      throw new BadRequestException('At least one pet must be provided');
    }

    // Validate business exists
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    // Validate client exists
    const client = await this.userRepository.findOne({
      where: { id: clientId },
    });
    if (!client) {
      throw new NotFoundException('Client not found');
    }

    // Validate all pets belong to client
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

    // Validate services exist and belong to business
    const uniqueServiceIds = [...new Set(serviceIds)]; // Remover duplicados
    const services = await this.serviceRepository.find({
      where: uniqueServiceIds.map(id => ({ id, businessId })),
    });
    if (services.length !== uniqueServiceIds.length) {
      throw new BadRequestException('One or more services not found or do not belong to this business');
    }

    // Check if time slot is available
    const isAvailable = await this.isTimeSlotAvailable(
      businessId,
      appointmentDate,
      appointmentTime,
      durationMinutes
    );
    if (!isAvailable) {
      throw new BadRequestException('Selected time slot is not available');
    }

    // Create appointment with corrected date handling
    const appointment = new Appointment();
    
    // Fix: Use same date parsing as getAvailableSlots
    const [year, month, day] = appointmentDate.split('-').map(Number);
    appointment.appointmentDate = new Date(year, month - 1, day);
    
    appointment.appointmentTime = appointmentTime;
    appointment.durationMinutes = durationMinutes;
    appointment.type = AppointmentType.CLIENT_REQUEST;
    appointment.status = AppointmentStatus.CONFIRMED; // Direct confirmation for mobile app
    appointment.totalAmount = totalAmount;
    appointment.notes = notes || '';
    appointment.businessId = businessId;
    appointment.clientId = clientId;
    appointment.paymentStatus = paymentStatus || PaymentStatus.PENDING;
    appointment.requiresTransport = requiresTransport || false;

    // Campos legacy para compatibilidade (usar primeiro pet/serviço)
    appointment.petId = finalPetIds[0];
    appointment.serviceId = serviceIds[0];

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

    // Generate confirmation codes if transport is required
    if (requiresTransport) {
      await this.confirmationCodesService.generateCodesForAppointment(savedAppointment.id);
    }

    // Invalidar caches relacionados após criar appointment
    await this.invalidateAvailableSlotsCache(businessId, appointmentDate);

    // Recarregar appointment com todas as relações
    const fullAppointment = await this.appointmentRepository.findOne({
      where: { id: savedAppointment.id },
      relations: ['business', 'pets', 'services', 'client', 'pet', 'service'] // incluir legacy relations
    });

    if (fullAppointment) {
      // Agendar lembretes de notificação
      try {
        await this.notificationsService.scheduleAppointmentReminders(fullAppointment);
      } catch (error) {
        console.error(`Failed to schedule reminders for appointment ${savedAppointment.id}:`, error);
        // Não falhar a operação se o agendamento de lembretes falhar
      }
    }

    return fullAppointment || savedAppointment;
  }

  async getClientAppointments(clientId: string): Promise<Appointment[]> {
    const cacheKey = `cache:client:appointments:${clientId}`;
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const appointments = await this.appointmentRepository.find({
      where: { clientId },
      relations: ['business', 'pets', 'services', 'pet', 'service', 'payment'],
      order: {
        appointmentDate: 'DESC',
        appointmentTime: 'DESC',
      },
    });

    // Cache por 10 minutos
    await this.redisService.setJson(cacheKey, appointments, REDIS_TTL.CACHE_SHORT);
    
    return appointments;
  }

  async getClientAppointment(clientId: string, appointmentId: string): Promise<Appointment> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId, clientId },
      relations: ['business', 'pets', 'services', 'pet', 'service', 'payment'],
    });

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    return appointment;
  }

  async getAvailableSlots(businessId: string, date: string, durationMinutes: number): Promise<string[]> {
    // Cache key baseado nos parâmetros
    const cacheKey = `cache:available_slots:${businessId}:${date}:${durationMinutes}`;
    
    // Para o dia atual, cache por menos tempo pois os slots mudam mais frequentemente
    const today = new Date().toISOString().split('T')[0];
    const isToday = date === today;
    const cacheTTL = isToday ? REDIS_TTL.CACHE_SHORT : REDIS_TTL.CACHE_MEDIUM;
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<string[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    // Get business operating hours for the day
    // Usar uma abordagem mais robusta para evitar problemas de timezone
    const [year, month, day] = date.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day); // month é 0-indexed
    const dayOfWeek = this.getDayOfWeekEnum(dateObj.getDay());
    const duration = Number(durationMinutes); // Garantir que seja number

    const operatingHour = await this.operatingHourRepository.findOne({
      where: { businessId, dayOfWeek },
    });

    if (!operatingHour || !operatingHour.isOpen) {
      // Cache resultado vazio por mais tempo (business fechado não muda frequentemente)
      await this.redisService.setJson(cacheKey, [], REDIS_TTL.CACHE_LONG);
      return []; // Business is closed on this day
    }

    // Get break times for this day and business
    const breakTimes = await this.breakTimeRepository.find({
      where: { businessId, dayOfWeek, isActive: true },
    });

    // Get all existing appointments for this day and business (including holds)
    // Usar a mesma abordagem para criar a data para comparação
    const appointmentDate = new Date(year, month - 1, day);
    const existingAppointments = await this.appointmentRepository.find({
      where: {
        businessId,
        appointmentDate,
      },
    });

    // Filter out expired holds
    const now = new Date();
    const validAppointments = existingAppointments.filter(appointment => {
      // Se não é hold, sempre é válido
      if (!appointment.isHold) {
        return true;
      }
      // Se é hold, verificar se ainda não expirou
      return appointment.holdExpiresAt && appointment.holdExpiresAt > now;
    });

    // Generate time slots
    const slots: string[] = [];
    const openTime = this.parseTime(operatingHour.openTime);
    const closeTime = this.parseTime(operatingHour.closeTime);

    // Calculate starting time based on current time if it's today
    const today_date = new Date();
    today_date.setHours(0, 0, 0, 0);
    const selectedDate = new Date(year, month - 1, day);
    selectedDate.setHours(0, 0, 0, 0);
    
    let startTime = openTime;
    
    // If it's today, start from the next available slot after current time
    if (selectedDate.getTime() === today_date.getTime()) {
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      
      // Round up to next 30-minute interval and add buffer time
      const bufferMinutes = 30; // 30 minutes buffer for preparation
      const minimumStartTime = currentMinutes + bufferMinutes;
      
      // Round up to next 30-minute slot (:00 or :30)
      const nextSlot = Math.ceil(minimumStartTime / 30) * 30;
      
      startTime = Math.max(openTime, nextSlot);
    }

    // Generate 30-minute intervals starting from the calculated start time
    for (let time = startTime; time + duration <= closeTime; time += 30) {
      const timeStr = this.formatTime(time);
      
      // Check if this slot conflicts with existing appointments (including valid holds)
      const hasAppointmentConflict = validAppointments.some(appointment => {
        const appointmentStart = this.parseTime(appointment.appointmentTime);
        const appointmentEnd = appointmentStart + appointment.durationMinutes;
        
        return (
          (time >= appointmentStart && time < appointmentEnd) ||
          (time + duration > appointmentStart && time + duration <= appointmentEnd) ||
          (time <= appointmentStart && time + duration >= appointmentEnd)
        );
      });

      // Check if this slot conflicts with break times
      const hasBreakTimeConflict = breakTimes.some(breakTime => {
        const breakStart = this.parseTime(breakTime.startTime);
        const breakEnd = this.parseTime(breakTime.endTime);
        
        return (
          (time >= breakStart && time < breakEnd) ||
          (time + duration > breakStart && time + duration <= breakEnd) ||
          (time <= breakStart && time + duration >= breakEnd)
        );
      });

      if (!hasAppointmentConflict && !hasBreakTimeConflict) {
        slots.push(timeStr);
      }
    }

    // Cache o resultado
    await this.redisService.setJson(cacheKey, slots, cacheTTL);

    return slots;
  }

  private async isTimeSlotAvailable(
    businessId: string,
    date: string,
    time: string,
    durationMinutes: number
  ): Promise<boolean> {
    const availableSlots = await this.getAvailableSlots(businessId, date, durationMinutes);
    return availableSlots.includes(time);
  }

  private parseTime(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private formatTime(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  }

  private getDayOfWeekEnum(dayNumber: number): DayOfWeek {
    const dayMap: { [key: number]: DayOfWeek } = {
      0: DayOfWeek.SUNDAY,
      1: DayOfWeek.MONDAY,
      2: DayOfWeek.TUESDAY,
      3: DayOfWeek.WEDNESDAY,
      4: DayOfWeek.THURSDAY,
      5: DayOfWeek.FRIDAY,
      6: DayOfWeek.SATURDAY,
    };
    return dayMap[dayNumber];
  }

  /**
   * Invalida o cache de slots disponíveis para um business e data específicos
   */
  private async invalidateAvailableSlotsCache(businessId: string, date: string): Promise<void> {
    try {
      const pattern = `cache:available_slots:${businessId}:${date}:*`;
      const keys = await this.redisService.keys(pattern);
      if (keys.length > 0) {
        await this.redisService.del(...keys);
      }
    } catch (error) {
      console.error('Error invalidating available slots cache:', error);
      // Não falhar a operação se a invalidação do cache falhar
    }
  }
} 