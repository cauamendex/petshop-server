import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentStatus, PaymentProvider } from '../entities/payment.entity';
import { Appointment, AppointmentStatus, AppointmentType } from '../../appointments/entities/appointment.entity';

export interface CreatePaymentDto {
  amount: number;
  userId: string;
  businessId: string;
  description?: string;
  notes?: string;
}

export interface UpdatePaymentStatusDto {
  status: PaymentStatus;
  externalTransactionId?: string;
  externalOrderId?: string;
  externalResponse?: string;
  paidAt?: Date;
  method?: string;
  notes?: string;
}

@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(Payment)
    private paymentRepository: Repository<Payment>,
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
  ) {}

  /**
   * Cria um novo pagamento
   */
  async createPayment(data: CreatePaymentDto): Promise<Payment> {
    const payment = this.paymentRepository.create({
      amount: data.amount,
      userId: data.userId,
      businessId: data.businessId,
      description: data.description,
      notes: data.notes,
      status: PaymentStatus.PENDING,
      provider: PaymentProvider.MANUAL, // Por enquanto manual, futuramente PagarMe
    });

    return await this.paymentRepository.save(payment);
  }

  /**
   * Busca um pagamento por ID
   */
  async findById(id: string): Promise<Payment> {
    const payment = await this.paymentRepository.findOne({ 
      where: { id },
      relations: ['user', 'business']
    });

    if (!payment) {
      throw new NotFoundException(`Payment with ID ${id} not found`);
    }

    return payment;
  }

  /**
   * Lista pagamentos de um usuário
   */
  async findByUserId(userId: string): Promise<Payment[]> {
    return await this.paymentRepository.find({
      where: { userId },
      relations: ['business'],
      order: { createdAt: 'DESC' }
    });
  }

  /**
   * Lista pagamentos de um business
   */
  async findByBusinessId(businessId: string): Promise<Payment[]> {
    return await this.paymentRepository.find({
      where: { businessId },
      relations: ['user'],
      order: { createdAt: 'DESC' }
    });
  }

  /**
   * Atualiza o status de um pagamento
   */
  async updatePaymentStatus(id: string, data: UpdatePaymentStatusDto): Promise<Payment> {
    const payment = await this.findById(id);

    Object.assign(payment, data);

    if (data.status === PaymentStatus.PAID && !payment.paidAt) {
      payment.paidAt = new Date();
    }

    if (data.status === PaymentStatus.REFUNDED && !payment.refundedAt) {
      payment.refundedAt = new Date();
    }

    return await this.paymentRepository.save(payment);
  }

  /**
   * Marca um pagamento como pago
   */
  async markAsPaid(
    id: string, 
    externalData?: { transactionId?: string; orderId?: string; response?: string }
  ): Promise<Payment> {
    return await this.updatePaymentStatus(id, {
      status: PaymentStatus.PAID,
      paidAt: new Date(),
      externalTransactionId: externalData?.transactionId,
      externalOrderId: externalData?.orderId,
      externalResponse: externalData?.response,
    });
  }

  /**
   * Marca um pagamento como falhado
   */
  async markAsFailed(id: string, reason?: string): Promise<Payment> {
    return await this.updatePaymentStatus(id, {
      status: PaymentStatus.FAILED,
      notes: reason,
    });
  }

  /**
   * Busca pagamento por ID de transação externa (PagarMe)
   */
  async findByExternalTransactionId(externalTransactionId: string): Promise<Payment | null> {
    return await this.paymentRepository.findOne({
      where: { externalTransactionId },
      relations: ['user', 'business']
    });
  }

  /**
   * Busca appointments que têm paymentId para debug
   */
  async getAppointmentsWithPayments(userId?: string): Promise<any[]> {
    const query = this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.payment', 'payment')
      .where('appointment.paymentId IS NOT NULL');

    if (userId) {
      query.andWhere('appointment.clientId = :userId', { userId });
    }

    const appointments = await query
      .select([
        'appointment.id',
        'appointment.status',
        'appointment.paymentId',
        'appointment.totalAmount',
        'appointment.appointmentDate',
        'appointment.appointmentTime',
        'payment.id',
        'payment.status',
        'payment.amount',
        'payment.method',
        'payment.provider'
      ])
      .getMany();

    return appointments;
  }

  /**
   * Busca pagamento por appointmentId
   */
  async findByAppointmentId(appointmentId: string): Promise<Payment | null> {
    console.log(`🔍 PaymentService.findByAppointmentId - Buscando appointment: ${appointmentId}`);
    
    // Primeiro buscar o appointment para obter o paymentId
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId },
      select: ['paymentId', 'id', 'status', 'totalAmount']
    });

    console.log(`📋 Appointment encontrado:`, appointment ? 'SIM' : 'NÃO');
    
    if (!appointment) {
      console.log(`❌ Appointment não encontrado: ${appointmentId}`);
      return null;
    }

    console.log(`📋 Appointment data:`, {
      id: appointment.id,
      paymentId: appointment.paymentId,
      status: appointment.status,
      totalAmount: appointment.totalAmount
    });

    if (!appointment.paymentId) {
      console.log(`💳 Appointment ${appointmentId} não tem paymentId associado`);
      return null;
    }

    console.log(`💳 Buscando payment com ID: ${appointment.paymentId}`);

    // Buscar o payment usando o paymentId
    const payment = await this.paymentRepository.findOne({
      where: { id: appointment.paymentId },
      relations: ['user', 'business']
    });

    console.log(`💳 Payment encontrado:`, payment ? 'SIM' : 'NÃO');
    
    if (payment) {
      console.log(`💳 Payment data:`, {
        id: payment.id,
        amount: payment.amount,
        status: payment.status,
        method: payment.method,
        userId: payment.userId
      });
    }

    return payment;
  }

  /**
   * Financial Overview - Visão geral financeira baseada em appointments
   */
  async getFinancialOverview(businessId: string, startDate?: Date, endDate?: Date) {
    let currentStartDate: Date;
    let currentEndDate: Date;
    let previousStartDate: Date;
    let previousEndDate: Date;

    if (startDate && endDate) {
      // Usar as datas fornecidas
      currentStartDate = startDate;
      currentEndDate = endDate;
      
      // Calcular período anterior com a mesma duração
      const duration = endDate.getTime() - startDate.getTime();
      previousEndDate = new Date(startDate.getTime() - 1); // Um dia antes do período atual
      previousStartDate = new Date(previousEndDate.getTime() - duration);
    } else {
      // Fallback para mês atual se não forem fornecidas datas
      const today = new Date();
      currentStartDate = new Date(today.getFullYear(), today.getMonth(), 1);
      currentEndDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      previousStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      previousEndDate = new Date(today.getFullYear(), today.getMonth(), 0);
    }

    // Buscar appointments confirmados/completos no período atual
    const currentAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: currentStartDate,
        endDate: currentEndDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    // Buscar appointments do período anterior para calcular crescimento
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

    // Calcular estatísticas usando appointments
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

  /**
   * Monthly Earnings Trend - Tendência de receitas mensais
   */
  async getMonthlyEarningsTrend(businessId: string, monthsCount: number = 12) {
    const today = new Date();
    const months: { month: string; gross: number; net: number }[] = [];

    // Gerar últimos N meses
    for (let i = monthsCount - 1; i >= 0; i--) {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const startDate = new Date(date.getFullYear(), date.getMonth(), 1);
      const endDate = new Date(date.getFullYear(), date.getMonth() + 1, 0);

      const appointments = await this.appointmentRepository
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

      const gross = appointments.reduce((sum, apt) => sum + (apt.totalAmount || 0), 0);
      const net = gross - Math.round(gross * 0.10);

      months.push({
        month: date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }),
        gross,
        net
      });
    }

    return months;
  }

  /**
   * Category Earnings - Receitas por categoria de serviço
   */
  async getCategoryEarnings(businessId: string, startDate?: Date, endDate?: Date) {
    let queryStartDate: Date;
    let queryEndDate: Date;

    if (startDate && endDate) {
      queryStartDate = startDate;
      queryEndDate = endDate;
    } else {
      // Fallback para mês atual
      const today = new Date();
      queryStartDate = new Date(today.getFullYear(), today.getMonth(), 1);
      queryEndDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    }

    const appointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.appointmentDate BETWEEN :startDate AND :endDate', {
        startDate: queryStartDate,
        endDate: queryEndDate
      })
      .andWhere('appointment.type = :type', { type: AppointmentType.CLIENT_REQUEST })
      .andWhere('appointment.status IN (:...statuses)', { 
        statuses: [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.IN_SERVICE] 
      })
      .getMany();

    const categoryMap = new Map<string, number>();

    appointments.forEach(appointment => {
      if (appointment.service) {
        const category = appointment.service.category;
        const currentEarnings = categoryMap.get(category) || 0;
        categoryMap.set(category, currentEarnings + (appointment.totalAmount || 0));
      }
    });

    return Array.from(categoryMap.entries()).map(([category, earnings]) => ({
      category,
      earnings
    }));
  }

  /**
   * Available Balance - Saldo disponível baseado em pagamentos confirmados
   */
  async getAvailableBalance(businessId: string) {
    // Buscar todos os pagamentos confirmados/pagos
    const paidPayments = await this.paymentRepository
      .createQueryBuilder('payment')
      .where('payment.businessId = :businessId', { businessId })
      .andWhere('payment.status = :status', { status: PaymentStatus.PAID })
      .orderBy('payment.paidAt', 'DESC')
      .getMany();

    const totalPaid = paidPayments.reduce((sum, payment) => sum + payment.amount, 0);
    const platformFees = Math.round(totalPaid * 0.10);
    const availableBalance = totalPaid - platformFees;

    return {
      totalPaid,
      platformFees,
      availableBalance,
      paymentsCount: paidPayments.length,
      lastPaymentDate: paidPayments.length > 0 ? paidPayments[0].paidAt : null
    };
  }

  /**
   * Recent Transactions - Transações recentes
   */
  async getRecentTransactions(businessId: string, limit: number = 10) {
    return this.paymentRepository
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.user', 'user')
      .where('payment.businessId = :businessId', { businessId })
      .andWhere('payment.status IN (:...statuses)', { 
        statuses: [PaymentStatus.PAID, PaymentStatus.PENDING, PaymentStatus.PROCESSING] 
      })
      .orderBy('payment.createdAt', 'DESC')
      .limit(limit)
      .getMany();
  }

  /**
   * Payment History - Histórico de pagamentos com filtros e paginação
   */
  async getPaymentHistory(businessId: string, startDate?: Date, endDate?: Date, page: number = 1, limit: number = 10) {
    const query = this.paymentRepository
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.user', 'user')
      .where('payment.businessId = :businessId', { businessId });

    if (startDate) {
      query.andWhere('payment.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('payment.createdAt <= :endDate', { endDate });
    }

    query.orderBy('payment.createdAt', 'DESC');

    // Calcular offset para paginação
    const offset = (page - 1) * limit;
    query.skip(offset).take(limit);

    // Executar query e contar total
    const [payments, total] = await query.getManyAndCount();

    // Calcular metadados de paginação
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPreviousPage = page > 1;

    return {
      data: payments,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems: total,
        limit,
        hasNextPage,
        hasPreviousPage,
        nextPage: hasNextPage ? page + 1 : null,
        previousPage: hasPreviousPage ? page - 1 : null,
      }
    };
  }

  /**
   * Calcula estatísticas de pagamentos para um business
   */
  async getBusinessPaymentStats(businessId: string, startDate?: Date, endDate?: Date) {
    const query = this.paymentRepository.createQueryBuilder('payment')
      .where('payment.businessId = :businessId', { businessId });

    if (startDate) {
      query.andWhere('payment.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('payment.createdAt <= :endDate', { endDate });
    }

    const [payments, totalCount] = await query.getManyAndCount();

    const totalAmount = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const paidAmount = payments
      .filter(p => p.status === PaymentStatus.PAID)
      .reduce((sum, payment) => sum + payment.amount, 0);
    const refundedAmount = payments
      .filter(p => p.status === PaymentStatus.REFUNDED)
      .reduce((sum, payment) => sum + payment.refundedAmount, 0);

    const statusCounts = payments.reduce((acc, payment) => {
      acc[payment.status] = (acc[payment.status] || 0) + 1;
      return acc;
    }, {} as Record<PaymentStatus, number>);

    return {
      totalCount,
      totalAmount,
      paidAmount,
      refundedAmount,
      statusCounts,
    };
  }
} 