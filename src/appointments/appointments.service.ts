import { Injectable, NotFoundException, Inject, forwardRef, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Appointment, AppointmentStatus, AppointmentType, PaymentStatus as AppointmentPaymentStatus } from './entities/appointment.entity';
import { Business } from '../businesses/entities/business.entity';
import { Payout, PayoutStatus, PayoutMethod } from './entities/payout.entity';
import { CreateBreakTimeDto } from './dto/create-break-time.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { DayOfWeek } from '../businesses/entities/business-operating-hour.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { RedisService } from '../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../redis/redis-keys.constants';
import { Service } from '../services/entities/service.entity';
import { BusinessesService } from '../businesses/businesses.service';
import { Pet } from '../pets/entities/pet.entity';
import { User } from '../users/entities/user.entity';
import { PagarmeService } from '../pagarme/pagarme.service';
import { PaymentService } from '../payments/services/payment.service';
import { PaymentMethod, PaymentProvider, PaymentStatus as PaymentEntityStatus } from '../payments/entities/payment.entity';
import { PetSize } from '../common/enums/pet-size.enum';
import { ConfirmationCodesService } from './confirmation-codes.service';

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(Payout)
    private payoutRepository: Repository<Payout>,
    @Inject(forwardRef(() => NotificationsService))
    private notificationsService: NotificationsService,
    private redisService: RedisService,
    @InjectRepository(Service)
    private serviceRepository: Repository<Service>,
    @InjectRepository(Pet)
    private petRepository: Repository<Pet>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private businessesService: BusinessesService,
    private pagarmeService: PagarmeService,
    private paymentService: PaymentService,
    private confirmationCodesService: ConfirmationCodesService,
  ) {}

  async findByBusiness(businessId: string, startDate?: Date, endDate?: Date): Promise<Appointment[]> {
    // Cache key baseado nos parâmetros
    const dateRange = startDate && endDate ? `${startDate.toISOString().split('T')[0]}_${endDate.toISOString().split('T')[0]}` : 'all';
    const cacheKey = `${REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, dateRange)}`;
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const queryBuilder = this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId });

    if (startDate && endDate) {
      // Use the same timezone-safe date handling as in client-appointments
      // Convert Date objects to the same format we use for saving
      const startDateFormatted = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
      const endDateFormatted = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
      
      queryBuilder.andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: startDateFormatted,
        endDate: endDateFormatted,
      });
    }

    const result = await queryBuilder
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .getMany();

    // Cache o resultado por 10 minutos
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_MEDIUM);
    
    return result;
  }

  async findOne(id: string, businessId: string): Promise<Appointment> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id, businessId },
      relations: ['client', 'pet', 'service', 'business'],
    });

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    return appointment;
  }

  async updateStatus(id: string, businessId: string, status: AppointmentStatus): Promise<Appointment> {
    const appointment = await this.findOne(id, businessId);
    const previousStatus = appointment.status;
    
    appointment.status = status;
    const savedAppointment = await this.appointmentRepository.save(appointment);
    
    // Invalidar caches relacionados quando status muda
    await this.invalidateAppointmentCaches(businessId);
    
    // Disparar notificação apenas se o status realmente mudou
    if (previousStatus !== status) {
      try {
        await this.notificationsService.sendAppointmentStatusUpdate(appointment.id, status);
      } catch (error) {
        console.error(`Failed to send status update notification for appointment ${id}:`, error);
        // Não falhar a operação se a notificação falhar
      }
    }
    
    return savedAppointment;
  }

  async getTodayAppointments(businessId: string): Promise<Appointment[]> {
    const today = new Date();
    const todayKey = today.toISOString().split('T')[0];
    const cacheKey = REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, `today_${todayKey}`);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    // Use timezone-safe date creation
    const todayFormatted = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    
    const result = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate = :today', { today: todayFormatted })
      .orderBy('appointment.appointmentTime', 'ASC')
      .getMany();

    // Cache por 5 minutos (dados do dia atual mudam frequentemente)
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_SHORT);
    
    return result;
  }

  async getWeekAppointments(businessId: string, date: string): Promise<Appointment[]> {
    const cacheKey = REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, `week_${date}`);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    // Parse the date string to get the week
    const [year, month, day] = date.split('-').map(Number);
    const selectedDate = new Date(year, month - 1, day);
    
    // Get start and end of week (Monday to Sunday)
    const startOfWeek = new Date(selectedDate);
    const dayOfWeek = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1); // Adjust for Monday start
    startOfWeek.setDate(diff);
    startOfWeek.setHours(0, 0, 0, 0);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);
    
    const result = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: startOfWeek,
        endDate: endOfWeek
      })
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .getMany();

    // Cache por 30 minutos
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_MEDIUM);
    
    return result;
  }

  async getMonthAppointments(businessId: string, year: number, month: number): Promise<Appointment[]> {
    const cacheKey = REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, `month_${year}_${month}`);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    // Create start and end of month
    const startOfMonth = new Date(year, month - 1, 1);
    startOfMonth.setHours(0, 0, 0, 0);
    
    const endOfMonth = new Date(year, month, 0); // Last day of the month
    endOfMonth.setHours(23, 59, 59, 999);
    
    const result = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: startOfMonth,
        endDate: endOfMonth
      })
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .getMany();

    // Cache por 2 horas (dados do mês mudam menos frequentemente)
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_LONG);
    
    return result;
  }

  async getDayAppointments(businessId: string, date: string): Promise<Appointment[]> {
    const cacheKey = REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, `day_${date}`);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    // Parse the date string
    const [year, month, day] = date.split('-').map(Number);
    const selectedDate = new Date(year, month - 1, day);
    
    const result = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate = :date', { date: selectedDate })
      .orderBy('appointment.appointmentTime', 'ASC')
      .getMany();

    // Cache por 10 minutos para dias específicos
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_SHORT);
    
    return result;
  }

  async getUpcomingAppointments(businessId: string, limit: number = 10): Promise<Appointment[]> {
    const cacheKey = `${REDIS_KEYS.APPOINTMENTS_BY_BUSINESS(businessId, 'upcoming')}_${limit}`;
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<Appointment[]>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const now = new Date();
    
    const result = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.appointmentDate >= :now', { now })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] 
      })
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .limit(limit)
      .getMany();

    // Cache por 5 minutos (dados próximos mudam frequentemente)
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_SHORT);
    
    return result;
  }

  async createBreakTime(businessId: string, createBreakTimeDto: CreateBreakTimeDto): Promise<Appointment[]> {
    const business = await this.businessRepository.findOne({
      where: { id: businessId },
    });

    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const { date, startTime, endTime, description, isRecurring, recurringDays } = createBreakTimeDto;
    const breakTimeAppointments: Appointment[] = [];

    if (isRecurring && recurringDays && recurringDays.length > 0) {
      // Create recurring break times for the next 12 weeks
      // Parse date as local date to avoid timezone issues
      const [year, month, day] = date.split('-').map(Number);
      const startDate = new Date(year, month - 1, day);
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 3); // 3 months ahead

      for (let currentDate = new Date(startDate); currentDate <= endDate; currentDate.setDate(currentDate.getDate() + 1)) {
        const dayOfWeek = this.getDayOfWeekFromDate(currentDate);
        
        if (recurringDays.includes(dayOfWeek)) {
          const breakTime = await this.createSingleBreakTime(
            businessId,
            currentDate,
            startTime,
            endTime,
            description || 'Horário de pausa recorrente'
          );
          breakTimeAppointments.push(breakTime);
        }
      }
    } else {
      // Create single break time
      // Parse date as local date to avoid timezone issues
      const [year, month, day] = date.split('-').map(Number);
      const localDate = new Date(year, month - 1, day);
      
      const breakTime = await this.createSingleBreakTime(
        businessId,
        localDate,
        startTime,
        endTime,
        description || 'Horário de pausa'
      );
      breakTimeAppointments.push(breakTime);
    }

    return breakTimeAppointments;
  }

  private async createSingleBreakTime(
    businessId: string,
    date: Date,
    startTime: string,
    endTime: string,
    description: string
  ): Promise<Appointment> {
    // Calculate duration in minutes
    const start = new Date(`2000-01-01T${startTime}:00`);
    const end = new Date(`2000-01-01T${endTime}:00`);
    const durationMinutes = Math.round((end.getTime() - start.getTime()) / (1000 * 60));

    const breakTime = new Appointment();
    breakTime.appointmentDate = date;
    breakTime.appointmentTime = startTime;
    breakTime.durationMinutes = durationMinutes;
    breakTime.type = AppointmentType.OWNER_BREAK_TIME;
    breakTime.status = AppointmentStatus.CONFIRMED;
    breakTime.totalAmount = 0;
    breakTime.notes = description;
    breakTime.businessId = businessId;

    return this.appointmentRepository.save(breakTime);
  }

  private getDayOfWeekFromDate(date: Date): DayOfWeek {
    const dayIndex = date.getDay(); // 0 = Sunday, 1 = Monday, etc.
    const dayMap = {
      0: DayOfWeek.SUNDAY,
      1: DayOfWeek.MONDAY,
      2: DayOfWeek.TUESDAY,
      3: DayOfWeek.WEDNESDAY,
      4: DayOfWeek.THURSDAY,
      5: DayOfWeek.FRIDAY,
      6: DayOfWeek.SATURDAY,
    };
    return dayMap[dayIndex];
  }

  async deleteBreakTime(id: string, businessId: string): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id, businessId, type: AppointmentType.OWNER_BREAK_TIME },
    });

    if (!appointment) {
      throw new NotFoundException('Break time not found');
    }

    await this.appointmentRepository.remove(appointment);
  }

  async getDashboardStats(businessId: string): Promise<{
    todayAppointments: number;
    monthlyRevenue: number;
    monthlyPetsServed: number;
    weeklyOccupancyRate: number;
    weeklyBookings: Array<{ week: string; bookings: number }>;
    revenueByService: Array<{ service: string; revenue: number }>;
  }> {
    const today = new Date();
    const todayKey = today.toISOString().split('T')[0];
    const cacheKey = REDIS_KEYS.DAILY_STATS(businessId, todayKey);
    
    // Tentar buscar do cache primeiro
    const cachedResult = await this.redisService.getJson<any>(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    
    // Calculate current week
    const startOfCurrentWeek = new Date(today);
    startOfCurrentWeek.setDate(today.getDate() - today.getDay() + 1); // Monday
    const endOfCurrentWeek = new Date(startOfCurrentWeek);
    endOfCurrentWeek.setDate(startOfCurrentWeek.getDate() + 6); // Sunday

    // Today's appointments count
    const todayFormatted = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayAppointments = await this.appointmentRepository.count({
      where: {
        businessId,
        appointmentDate: todayFormatted,
        type: AppointmentType.CLIENT_REQUEST
      }
    });

    // Monthly revenue and pets served
    const monthlyAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startOfMonth AND :endOfMonth', {
        startOfMonth,
        endOfMonth
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .getMany();

    const monthlyRevenue = monthlyAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
    const monthlyPetsServed = new Set(monthlyAppointments.map(apt => apt.pet?.id).filter(Boolean)).size;

    // Weekly bookings for chart (last 4 weeks)
    const weeklyBookings: Array<{ week: string; bookings: number }> = [];
    
    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date(startOfCurrentWeek);
      weekStart.setDate(startOfCurrentWeek.getDate() - (i * 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      
      const weekAppointments = await this.appointmentRepository.count({
        where: {
          businessId,
          appointmentDate: Between(weekStart, weekEnd),
          type: AppointmentType.CLIENT_REQUEST
        }
      });

      const weekLabel = `${weekStart.getDate().toString().padStart(2, '0')}/${(weekStart.getMonth() + 1).toString().padStart(2, '0')}`;
      
      weeklyBookings.push({
        week: weekLabel,
        bookings: weekAppointments
      });
    }

    // Revenue by service for chart
    const serviceRevenue = new Map<string, number>();
    monthlyAppointments.forEach(apt => {
      if (apt.service?.name) {
        const current = serviceRevenue.get(apt.service.name) || 0;
        serviceRevenue.set(apt.service.name, current + (apt.totalAmount || 0));
      }
    });

    const revenueByService = Array.from(serviceRevenue.entries())
      .map(([service, revenue]) => ({
        service,
        revenue
      }))
      .sort((a, b) => b.revenue - a.revenue) // Sort by revenue descending
      .slice(0, 5); // Top 5 services

    // Calculate weekly occupancy rate (current week)
    const currentWeekAppointments = await this.appointmentRepository.count({
      where: {
        businessId,
        appointmentDate: Between(startOfCurrentWeek, endOfCurrentWeek),
        type: AppointmentType.CLIENT_REQUEST
      }
    });

    // Assuming 10 slots per day, 7 days a week = 70 total slots
    const totalSlotsInWeek = 7 * 10;
    const weeklyOccupancyRate = Math.round((currentWeekAppointments / totalSlotsInWeek) * 100);

    const result = {
      todayAppointments,
      monthlyRevenue,
      monthlyPetsServed,
      weeklyOccupancyRate,
      weeklyBookings,
      revenueByService
    };

    // Cache o resultado por 10 minutos
    await this.redisService.setJson(cacheKey, result, REDIS_TTL.CACHE_MEDIUM);
    
    return result;
  }

  async getMonthlyAverages(businessId: string): Promise<{
    averageMonthlyAppointments: number;
    averageMonthlyRevenue: number;
    averageMonthlyPetsServed: number;
    averageMonthlyOccupancyRate: number;
  }> {
    const today = new Date();
    const monthsToAnalyze = 3; // Analisar últimos 3 meses
    
    let totalAppointments = 0;
    let totalRevenue = 0;
    let totalPetsServed = 0;
    let totalOccupancyRate = 0;
    
    for (let i = 0; i < monthsToAnalyze; i++) {
      const monthDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const startOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
      const endOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);
      
      // Get appointments for this month
      const monthlyAppointments = await this.appointmentRepository
        .createQueryBuilder('appointment')
        .leftJoinAndSelect('appointment.pet', 'pet')
        .where('appointment.businessId = :businessId', { businessId })
        .andWhere('appointment.appointmentDate BETWEEN :startOfMonth AND :endOfMonth', {
          startOfMonth,
          endOfMonth
        })
        .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
        .getMany();
      
      // Count appointments
      totalAppointments += monthlyAppointments.length;
      
      // Sum revenue
      totalRevenue += monthlyAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
      
      // Count unique pets
      const uniquePets = new Set(monthlyAppointments.map(apt => apt.pet?.id).filter(Boolean));
      totalPetsServed += uniquePets.size;
      
      // Calculate occupancy rate for this month
      const daysInMonth = endOfMonth.getDate();
      const totalSlotsInMonth = daysInMonth * 10; // Assumindo 10 slots por dia
      const monthlyOccupancyRate = monthlyAppointments.length > 0 
        ? Math.round((monthlyAppointments.length / totalSlotsInMonth) * 100)
        : 0;
      totalOccupancyRate += monthlyOccupancyRate;
    }
    
    return {
      averageMonthlyAppointments: Math.round(totalAppointments / monthsToAnalyze),
      averageMonthlyRevenue: Math.round(totalRevenue / monthsToAnalyze),
      averageMonthlyPetsServed: Math.round(totalPetsServed / monthsToAnalyze),
      averageMonthlyOccupancyRate: Math.round(totalOccupancyRate / monthsToAnalyze)
    };
  }

  async getFinancialOverview(businessId: string, period: 'week' | 'month' | 'quarter' | 'year' = 'month'): Promise<{
    grossRevenue: number;
    platformFees: number;
    netRevenue: number;
    totalAppointments: number;
    averageOrderValue: number;
    growthPercentage: number;
  }> {
    const today = new Date();
    let startDate: Date;
    let endDate: Date;
    let previousStartDate: Date;
    let previousEndDate: Date;

    switch (period) {
      case 'week':
        startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
        endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
        previousStartDate = new Date(startDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        previousEndDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'quarter':
        const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
        startDate = new Date(today.getFullYear(), quarterStartMonth, 1);
        endDate = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
        previousStartDate = new Date(today.getFullYear(), quarterStartMonth - 3, 1);
        previousEndDate = new Date(today.getFullYear(), quarterStartMonth, 0);
        break;
      case 'year':
        startDate = new Date(today.getFullYear(), 0, 1);
        endDate = new Date(today.getFullYear(), 11, 31);
        previousStartDate = new Date(today.getFullYear() - 1, 0, 1);
        previousEndDate = new Date(today.getFullYear() - 1, 11, 31);
        break;
      default: // month
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        previousStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        previousEndDate = new Date(today.getFullYear(), today.getMonth(), 0);
        break;
    }

    // Get current period appointments
    const currentAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate,
        endDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    // Get previous period appointments for growth calculation
    const previousAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: previousStartDate,
        endDate: previousEndDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    const grossRevenue = currentAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
    const platformFees = Math.round(grossRevenue * 0.10); // 10% platform fee
    const netRevenue = grossRevenue - platformFees;
    const totalAppointments = currentAppointments.length;
    const averageOrderValue = totalAppointments > 0 ? Math.round(grossRevenue / totalAppointments) : 0;

    const previousRevenue = previousAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
    const growthPercentage = previousRevenue > 0 
      ? Math.round(((grossRevenue - previousRevenue) / previousRevenue) * 100)
      : 0;

    return {
      grossRevenue,
      platformFees,
      netRevenue,
      totalAppointments,
      averageOrderValue,
      growthPercentage
    };
  }

  async getMonthlyEarningsTrend(businessId: string): Promise<Array<{
    month: string;
    gross: number;
    net: number;
    fees: number;
  }>> {
    const today = new Date();
    const monthlyData: Array<{
      month: string;
      gross: number;
      net: number;
      fees: number;
    }> = [];

    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const startOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
      const endOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);

      const monthlyAppointments = await this.appointmentRepository
        .createQueryBuilder('appointment')
        .where('appointment.businessId = :businessId', { businessId })
        .andWhere('appointment.appointmentDate BETWEEN :startOfMonth AND :endOfMonth', {
          startOfMonth,
          endOfMonth
        })
        .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
        .andWhere('appointment.status IN (:...statuses)', { 
          statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
        })
        .getMany();

      const gross = monthlyAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
      const fees = Math.round(gross * 0.10); // 10% platform fee
      const net = gross - fees;

      monthlyData.push({
        month: monthDate.toLocaleDateString('pt-BR', { month: 'short' }),
        gross,
        net,
        fees
      });
    }

    return monthlyData;
  }

  async getServiceEarnings(businessId: string, period: 'week' | 'month' | 'quarter' | 'year' = 'month'): Promise<Array<{
    service: string;
    earnings: number;
    bookings: number;
  }>> {
    const today = new Date();
    let startDate: Date;
    let endDate: Date;

    switch (period) {
      case 'week':
        startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
        endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
        break;
      case 'quarter':
        const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
        startDate = new Date(today.getFullYear(), quarterStartMonth, 1);
        endDate = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
        break;
      case 'year':
        startDate = new Date(today.getFullYear(), 0, 1);
        endDate = new Date(today.getFullYear(), 11, 31);
        break;
      default: // month
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        break;
    }

    const appointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate,
        endDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    const serviceMap = new Map<string, { earnings: number; bookings: number }>();

    appointments.forEach(apt => {
      const serviceName = apt.service?.name || 'Serviço não especificado';
      const current = serviceMap.get(serviceName) || { earnings: 0, bookings: 0 };
      
      serviceMap.set(serviceName, {
        earnings: current.earnings + (apt.totalAmount || 0),
        bookings: current.bookings + 1
      });
    });

    return Array.from(serviceMap.entries())
      .map(([service, data]) => ({
        service,
        earnings: data.earnings,
        bookings: data.bookings
      }))
      .sort((a, b) => b.earnings - a.earnings)
      .slice(0, 10); // Top 10 services
  }

  async getCategoryEarnings(businessId: string, period: 'week' | 'month' | 'quarter' | 'year' = 'month'): Promise<Array<{
    category: string;
    earnings: number;
    bookings: number;
  }>> {
    const today = new Date();
    let startDate: Date;
    let endDate: Date;

    switch (period) {
      case 'week':
        startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
        endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
        break;
      case 'quarter':
        const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
        startDate = new Date(today.getFullYear(), quarterStartMonth, 1);
        endDate = new Date(today.getFullYear(), quarterStartMonth + 3, 0);
        break;
      case 'year':
        startDate = new Date(today.getFullYear(), 0, 1);
        endDate = new Date(today.getFullYear(), 11, 31);
        break;
      default: // month
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);
        endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        break;
    }

    const appointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate,
        endDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    const categoryMap = new Map<string, { earnings: number; bookings: number }>();

    appointments.forEach(apt => {
      const categoryName = apt.service?.category || 'Categoria não especificada';
      const current = categoryMap.get(categoryName) || { earnings: 0, bookings: 0 };
      
      categoryMap.set(categoryName, {
        earnings: current.earnings + (apt.totalAmount || 0),
        bookings: current.bookings + 1
      });
    });

    return Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        earnings: data.earnings,
        bookings: data.bookings
      }))
      .sort((a, b) => b.earnings - a.earnings)
      .slice(0, 10); // Top 10 categories
  }

  async getAppointmentsHistory(
    businessId: string,
    page: number = 1,
    limit: number = 10,
    search?: string,
    status?: AppointmentStatus,
    paymentStatus?: AppointmentPaymentStatus,
    startDate?: string,
    endDate?: string
  ): Promise<{
    data: Appointment[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    summary: {
      totalAppointments: number;
      completedAppointments: number;
      upcomingAppointments: number;
      totalRevenue: number;
    };
  }> {
    const queryBuilder = this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST });

    // Search filter
    if (search) {
      queryBuilder.andWhere(
        '(LOWER(pet.name) LIKE LOWER(:search) OR LOWER(client.name) LIKE LOWER(:search) OR LOWER(service.name) LIKE LOWER(:search))',
        { search: `%${search}%` }
      );
    }

    // Status filter
    if (status) {
      queryBuilder.andWhere('appointment.status = :status', { status });
    }

    // Payment status filter
    if (paymentStatus) {
      queryBuilder.andWhere('appointment.paymentStatus = :paymentStatus', { paymentStatus });
    }

    // Date range filter
    if (startDate && endDate) {
      const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
      const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
      const start = new Date(startYear, startMonth - 1, startDay);
      const end = new Date(endYear, endMonth - 1, endDay);
      
      queryBuilder.andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: start,
        endDate: end,
      });
    }

    // Get total count for pagination
    const total = await queryBuilder.getCount();

    // Get all filtered appointments for summary calculations (without pagination)
    const allFilteredAppointments = await queryBuilder
      .select([
        'appointment.id',
        'appointment.status',
        'appointment.totalAmount',
        'appointment.appointmentDate',
        'appointment.appointmentTime'
      ])
      .getMany();

    // Calculate summary stats based on all filtered results
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const summary = {
      totalAppointments: total,
      completedAppointments: allFilteredAppointments.filter(a => a.status === AppointmentStatus.COMPLETED).length,
      upcomingAppointments: allFilteredAppointments.filter(a => {
        const appointmentDate = new Date(a.appointmentDate);
        appointmentDate.setHours(0, 0, 0, 0);
        return appointmentDate >= today && (a.status === AppointmentStatus.CONFIRMED || a.status === AppointmentStatus.PENDING);
      }).length,
      totalRevenue: allFilteredAppointments.reduce((sum, a) => sum + (a.totalAmount || 0), 0)
    };

    // Apply pagination and ordering for the actual data
    const data = await queryBuilder
      .orderBy('appointment.appointmentDate', 'DESC')
      .addOrderBy('appointment.appointmentTime', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      total,
      page,
      limit,
      totalPages,
      summary,
    };
  }

  async getMostRecentCompletedAppointmentForReview(userId: string): Promise<Appointment | null> {
    return await this.appointmentRepository.findOne({
      where: {
        clientId: userId,
        status: AppointmentStatus.COMPLETED,
        reviewRequested: false,
      },
      relations: ['business', 'service', 'pet'],
      order: {
        completedAt: 'DESC',
      },
    });
  }

  async markReviewRequested(appointmentId: string, userId: string): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId, clientId: userId },
    });

    if (!appointment) {
      throw new NotFoundException('Agendamento não encontrado');
    }

    appointment.reviewRequested = true;
    await this.appointmentRepository.save(appointment);
  }

  async remove(id: string): Promise<void> {
    await this.appointmentRepository.delete(id);
  }

  // Payout Management Methods
  async getPayoutHistory(businessId: string): Promise<Payout[]> {
    return this.payoutRepository
      .createQueryBuilder('payout')
      .where('payout.businessId = :businessId', { businessId })
      .orderBy('payout.payoutDate', 'DESC')
      .getMany();
  }

  async getPendingPayout(businessId: string): Promise<Payout | null> {
    return this.payoutRepository
      .createQueryBuilder('payout')
      .where('payout.businessId = :businessId', { businessId })
      .andWhere('payout.status = :status', { status: PayoutStatus.PENDING })
      .orderBy('payout.payoutDate', 'DESC')
      .getOne();
  }

  async createWeeklyPayout(businessId: string): Promise<Payout> {
    // Calculate weekly earnings
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay() + 1); // Monday
    startOfWeek.setHours(0, 0, 0, 0);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6); // Sunday
    endOfWeek.setHours(23, 59, 59, 999);

    const weeklyAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: startOfWeek,
        endDate: endOfWeek
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status = :status', { status: AppointmentStatus.COMPLETED })
      .getMany();

    const grossAmount = weeklyAppointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
    const platformFee = Math.round(grossAmount * 0.10); // 10% platform fee
    const netAmount = grossAmount - platformFee;

    // Create payout
    const payout = this.payoutRepository.create({
      businessId,
      grossAmount,
      platformFee,
      netAmount,
      status: PayoutStatus.PENDING,
      method: PayoutMethod.BANK_TRANSFER,
      payoutDate: new Date(),
    });

    return this.payoutRepository.save(payout);
  }

  async updatePayoutStatus(payoutId: string, businessId: string, status: PayoutStatus): Promise<Payout> {
    const payout = await this.payoutRepository.findOne({
      where: { id: payoutId, businessId }
    });

    if (!payout) {
      throw new NotFoundException('Payout not found');
    }

    payout.status = status;
    if (status === PayoutStatus.COMPLETED) {
      payout.processedAt = new Date();
    }

    return this.payoutRepository.save(payout);
  }

  /**
   * Invalida todos os caches relacionados a appointments de um business
   */
  private async invalidateAppointmentCaches(businessId: string): Promise<void> {
    try {
      const patterns = [
        `cache:appointments:${businessId}:*`,
        `stats:daily:${businessId}:*`,
        `stats:monthly:${businessId}:*`,
      ];
      
      for (const pattern of patterns) {
        const keys = await this.redisService.keys(pattern);
        if (keys.length > 0) {
          await this.redisService.del(...keys);
        }
      }
    } catch (error) {
      console.error('Error invalidating appointment caches:', error);
      // Não falhar a operação se a invalidação do cache falhar
    }
  }

  async confirmPaymentWithCard(appointmentId: string, cardData: {
    cardNumber: string;
    expiryDate: string;
    cvv: string;
    cardholderName: string;
    customerData?: {
      name: string;
      email: string;
      document: string;
      document_type: 'cpf' | 'cnpj';
    };
  }): Promise<{ success: boolean; paymentId?: string; error?: string }> {
    try {
      // Buscar appointment com todas as relações
      const appointment = await this.appointmentRepository.findOne({
        where: { id: appointmentId },
        relations: ['client', 'business', 'pets', 'services', 'services.prices', 'business.services'],
      });

      if (!appointment) {
        throw new BadRequestException('Agendamento não encontrado');
      }

      if (appointment.status !== AppointmentStatus.PENDING) {
        throw new BadRequestException('Este agendamento não está mais disponível para pagamento');
      }

      // Usar dados reais do usuário quando disponíveis
      const finalCustomerData = cardData.customerData || {
        name: appointment.client.name,
        email: appointment.client.email,
        document: appointment.client.document || '',
        document_type: 'cpf' as const,
        phone: appointment.client.phone,
      };

      // Validar se o usuário tem documento
      if (!finalCustomerData.document) {
        throw new BadRequestException('CPF do usuário é obrigatório para processar pagamento');
      }

      // Construir items detalhados para cada serviço
      const items: Array<{
        amount: number;
        description: string;
        quantity: number;
      }> = [];

      // Adicionar items dos serviços por pet
      if (appointment.pets && appointment.services) {
        for (const service of appointment.services) {
          // Encontrar o preço do serviço para o(s) pet(s)
          const servicePrice = service.prices?.[0]?.price || 0;
          
          // Criar um item para cada pet que vai receber este serviço
          for (const pet of appointment.pets) {
            items.push({
              amount: Math.round(servicePrice * 100), // Converter para centavos
              description: `${service.name} - ${pet.name}`,
              quantity: 1,
            });
          }
        }
      }

      // Adicionar transporte se necessário
      if (appointment.requiresTransport) {
        const taxiService = appointment.business.services?.find(service => service.category === 'TAXI_PET');
        if (taxiService && taxiService.prices && appointment.pets && appointment.pets.length > 0) {
          // Mapear tamanhos para encontrar o maior pet
          const sizeOrder = { [PetSize.SMALL]: 1, [PetSize.MEDIUM]: 2, [PetSize.LARGE]: 3 };
          
          // Encontrar o maior porte entre todos os pets
          const largestPet = appointment.pets.reduce((largest, pet) => {
            const currentSize = sizeOrder[pet.size] || 1;
            const largestSize = sizeOrder[largest.size] || 1;
            return currentSize > largestSize ? pet : largest;
          });
          
          // Encontrar o preço para o maior porte
          const priceForLargestPet = taxiService.prices.find(price => price.petSize === largestPet.size);
          
          if (priceForLargestPet) {
            items.push({
              amount: Math.round(priceForLargestPet.price * 100), // Converter para centavos
              description: `Transporte Pet - ${largestPet.name}`,
              quantity: 1,
            });
          }
        }
      }

      // Fallback se não conseguir construir items
      if (items.length === 0) {
        items.push({
          amount: Math.round(appointment.totalAmount * 100), // Converter para centavos
          description: `Agendamento #${appointment.id}`,
          quantity: 1,
        });
      }

      // Primeiro, criar um card token na PagarMe para o cartão
      const [month, year] = cardData.expiryDate.split('/');
      
      // Criar order na PagarMe com cartão
      const orderData = {
        items: items,
        payment_method: 'credit_card',
        customer: finalCustomerData,
        card_id: undefined, // Will be handled by PagarMe tokenization
        businessRecipientId: appointment.business.pagarmeRecipientId,
        card: {
          number: cardData.cardNumber,
          holder_name: cardData.cardholderName,
          exp_month: parseInt(month),
          exp_year: parseInt('20' + year),
          cvv: cardData.cvv,
        },
      };

      const pagarmeOrder = await this.pagarmeService.createOrderWithSplit(orderData);

      // Criar registro de pagamento
      const payment = await this.paymentService.createPayment({
        amount: appointment.totalAmount,
        userId: appointment.client.id,
        businessId: appointment.business.id,
        description: `Pagamento do agendamento #${appointment.id}`,
        notes: 'Pagamento via cartão de crédito',
      });

      // Atualizar payment com dados da PagarMe
      await this.paymentService.updatePaymentStatus(payment.id, {
        status: pagarmeOrder.status === 'paid' ? PaymentEntityStatus.PAID : PaymentEntityStatus.PROCESSING,
        method: PaymentMethod.CREDIT_CARD,
        externalTransactionId: pagarmeOrder.id,
        externalOrderId: pagarmeOrder.id,
        externalResponse: JSON.stringify(pagarmeOrder),
      });

      // Atualizar provider separadamente
      payment.provider = PaymentProvider.PAGARME;
      await this.paymentService.updatePaymentStatus(payment.id, {
        status: payment.status,
      });

      // Atualizar o appointment baseado no status do pagamento
      appointment.paymentId = payment.id;
      appointment.paymentStatus = pagarmeOrder.status === 'paid' ? AppointmentPaymentStatus.PAID : AppointmentPaymentStatus.PENDING;
      // Remove hold fields since payment process started
      appointment.isHold = false;
      appointment.holdExpiresAt = null;
      appointment.holdByClientId = null;
      
      // Se o pagamento foi aprovado, confirmar o agendamento
      if (pagarmeOrder.status === 'paid') {
        appointment.status = AppointmentStatus.CONFIRMED;
      } else {
        // Se ainda está processando, manter como CONFIRMED mas com payment PENDING
        appointment.status = AppointmentStatus.CONFIRMED;
      }
      
      await this.appointmentRepository.save(appointment);

      return {
        success: true,
        paymentId: payment.id,
      };

    } catch (error) {
      this.logger.error('Erro ao processar pagamento com cartão:', error);
      return {
        success: false,
        error: error.message || 'Erro ao processar pagamento',
      };
    }
  }

  async confirmPaymentWithPix(appointmentId: string, customerData?: {
    name: string;
    email: string;
    document: string;
    document_type: 'cpf' | 'cnpj';
  }): Promise<{ 
    success: boolean; 
    paymentId?: string; 
    qrCode?: string; 
    pixCode?: string; 
    expiresAt?: string;
    error?: string;
  }> {
    try {
      // Buscar appointment com todas as relações incluindo usuário
      const appointment = await this.appointmentRepository.findOne({
        where: { id: appointmentId },
        relations: ['client', 'business', 'pets', 'services', 'services.prices', 'business.services', 'business.services.prices'],
      });

      if (!appointment) {
        throw new BadRequestException('Agendamento não encontrado');
      }

      if (appointment.status !== AppointmentStatus.PENDING) {
        throw new BadRequestException('Este agendamento não está mais disponível para pagamento');
      }

      // Usar dados reais do usuário quando disponíveis
      const finalCustomerData = customerData || {
        name: appointment.client.name,
        email: appointment.client.email,
        document: appointment.client.document || '',
        document_type: 'cpf' as const,
        phone: appointment.client.phone,
      };

      // Validar se o usuário tem documento
      if (!finalCustomerData.document) {
        throw new BadRequestException('CPF do usuário é obrigatório para processar pagamento');
      }

      // Construir items detalhados para cada serviço
      const items: Array<{
        amount: number;
        description: string;
        quantity: number;
      }> = [];

      // Adicionar items dos serviços por pet
      if (appointment.pets && appointment.services) {
        for (const service of appointment.services) {
          // Encontrar o preço do serviço para o(s) pet(s)
          const servicePrice = service.prices?.[0]?.price || 0;
          
          // Criar um item para cada pet que vai receber este serviço
          for (const pet of appointment.pets) {
            items.push({
              amount: Math.round(servicePrice * 100), // Converter para centavos
              description: `${service.name} - ${pet.name}`,
              quantity: 1,
            });
          }
        }
      }

      // Adicionar transporte se necessário
      if (appointment.requiresTransport) {
        const taxiService = appointment.business.services?.find(service => service.category === 'TAXI_PET');
        if (taxiService && taxiService.prices && appointment.pets && appointment.pets.length > 0) {
          // Mapear tamanhos para encontrar o maior pet
          const sizeOrder = { [PetSize.SMALL]: 1, [PetSize.MEDIUM]: 2, [PetSize.LARGE]: 3 };
          
          // Encontrar o maior porte entre todos os pets
          const largestPet = appointment.pets.reduce((largest, pet) => {
            const currentSize = sizeOrder[pet.size] || 1;
            const largestSize = sizeOrder[largest.size] || 1;
            return currentSize > largestSize ? pet : largest;
          });
          
          // Encontrar o preço para o maior porte
          const priceForLargestPet = taxiService.prices.find(price => price.petSize === largestPet.size);
          
          if (priceForLargestPet) {
            items.push({
              amount: Math.round(priceForLargestPet.price * 100), // Converter para centavos
              description: `Transporte Pet - ${largestPet.name}`,
              quantity: 1,
            });
          }
        }
      }

      // Fallback se não conseguir construir items
      if (items.length === 0) {
        items.push({
          amount: Math.round(appointment.totalAmount * 100), // Converter para centavos
          description: `Agendamento #${appointment.id}`,
          quantity: 1,
        });
      }

      // Criar order na PagarMe com PIX
      const orderData = {
        items: items,
        payment_method: 'pix',
        customer: finalCustomerData,
        businessRecipientId: appointment.business.pagarmeRecipientId,
      };

      this.logger.debug('PagarMe PIX Order Data:', JSON.stringify(orderData, null, 2));

      const pagarmeOrder = await this.pagarmeService.createOrderWithSplit(orderData);

      // Criar registro de pagamento
      const payment = await this.paymentService.createPayment({
        amount: appointment.totalAmount,
        userId: appointment.client.id,
        businessId: appointment.business.id,
        description: `Pagamento do agendamento #${appointment.id}`,
        notes: 'Pagamento via PIX',
      });

      // Atualizar payment com dados da PagarMe
      await this.paymentService.updatePaymentStatus(payment.id, {
        status: PaymentEntityStatus.PENDING,
        method: PaymentMethod.PIX,
        externalTransactionId: pagarmeOrder.id,
        externalOrderId: pagarmeOrder.id,
        externalResponse: JSON.stringify(pagarmeOrder),
      });

      // Atualizar provider separadamente
      payment.provider = PaymentProvider.PAGARME;
      await this.paymentService.updatePaymentStatus(payment.id, {
        status: payment.status,
      });

      // Atualizar o status do appointment para aguardando pagamento
      appointment.status = AppointmentStatus.CONFIRMED; // Use CONFIRMED instead of AWAITING_PAYMENT since this status doesn't exist
      appointment.paymentStatus = AppointmentPaymentStatus.PENDING;
      appointment.paymentId = payment.id;
      // Remove hold fields since payment process started
      appointment.isHold = false;
      appointment.holdExpiresAt = null;
      appointment.holdByClientId = null;
      await this.appointmentRepository.save(appointment);

      // Extrair dados do PIX da resposta da PagarMe
      const pixData = pagarmeOrder.charges?.[0]?.last_transaction;
      const qrCode = pixData?.qr_code;
      const pixCode = pixData?.qr_code_url;
      const expiresAt = pixData?.expires_at;

      return {
        success: true,
        paymentId: payment.id,
        qrCode,
        pixCode,
        expiresAt,
      };

    } catch (error) {
      this.logger.error('Erro ao processar pagamento com PIX:', error);
      return {
        success: false,
        error: error.message || 'Erro ao processar pagamento',
      };
    }
  }

  async checkPaymentStatus(paymentId: string): Promise<{
    status: PaymentEntityStatus;
    isPaid: boolean;
    appointmentId?: string;
  }> {
    try {
      const payment = await this.paymentService.findById(paymentId);
      
      if (!payment) {
        throw new BadRequestException('Pagamento não encontrado');
      }

      // Verificar status na PagarMe se ainda está pendente
      if (payment.externalOrderId && payment.status === PaymentEntityStatus.PENDING) {
        // Aqui você poderia consultar a PagarMe para verificar o status
        // Por simplicidade, vamos apenas retornar o status atual
      }

      // Verificar se há appointment associado quando está pago
      let appointmentId: string | undefined;
      if (payment.status === PaymentEntityStatus.PAID) {
        const appointment = await this.appointmentRepository.findOne({
          where: { paymentId },
        });
        appointmentId = appointment?.id;
      }

      return {
        status: payment.status,
        isPaid: payment.status === PaymentEntityStatus.PAID,
        appointmentId,
      };

    } catch (error) {
      this.logger.error('Erro ao verificar status do pagamento:', error);
      throw error;
    }
  }

  async updateAppointmentTransport(appointmentId: string, requiresTransport: boolean): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new BadRequestException('Agendamento não encontrado');
    }

    appointment.requiresTransport = requiresTransport;
    await this.appointmentRepository.save(appointment);
  }

  async updateAppointmentStatus(appointmentId: string, status: AppointmentStatus): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new BadRequestException('Agendamento não encontrado');
    }

    appointment.status = status;
    await this.appointmentRepository.save(appointment);
  }

  async setAppointmentAwaitingPayment(appointmentId: string): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new BadRequestException('Agendamento não encontrado');
    }

    // Set status to awaiting payment - the countdown no longer affects the appointment
    appointment.status = AppointmentStatus.CONFIRMED; // Or create AWAITING_PAYMENT status
    appointment.paymentStatus = AppointmentPaymentStatus.PENDING;
    
    await this.appointmentRepository.save(appointment);
  }
} 