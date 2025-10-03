import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Appointment, AppointmentStatus } from './entities/appointment.entity';

@Injectable()
export class ConfirmationCodesService {
  constructor(
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
  ) {}

  /**
   * Gera um código de 4 dígitos aleatório
   */
  private generateCode(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
  }

  /**
   * Gera códigos de coleta e devolução para um agendamento
   */
  async generateCodesForAppointment(appointmentId: string): Promise<{ pickupCode: string; deliveryCode: string }> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId }
    });

    if (!appointment) {
      throw new Error('Agendamento não encontrado');
    }

    const pickupCode = this.generateCode();
    const deliveryCode = this.generateCode();

    // Garantir que os códigos sejam diferentes
    while (pickupCode === deliveryCode) {
      const newDeliveryCode = this.generateCode();
      if (newDeliveryCode !== pickupCode) {
        break;
      }
    }

    await this.appointmentRepository.update(appointmentId, {
      pickupCode,
      deliveryCode,
      requiresTransport: true
    });

    return { pickupCode, deliveryCode };
  }

  /**
   * Confirma a coleta do pet com código
   */
  async confirmPickup(appointmentId: string, code: string, driverNotes?: string): Promise<boolean> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId }
    });

    if (!appointment) {
      throw new Error('Agendamento não encontrado');
    }

    if (!appointment.pickupCode) {
      throw new Error('Código de coleta não foi gerado para este agendamento');
    }

    if (appointment.pickupCode !== code) {
      throw new Error('Código de coleta inválido');
    }

    if (appointment.pickupConfirmedAt) {
      throw new Error('Coleta já foi confirmada anteriormente');
    }

    // Primeiro atualiza para PET_COLLECTED
    await this.appointmentRepository.update(appointmentId, {
      pickupConfirmedAt: new Date(),
      status: AppointmentStatus.PET_COLLECTED,
      driverNotes: driverNotes || appointment.driverNotes
    });

    // Automaticamente transiciona para GOING_TO_ESTABLISHMENT
    setTimeout(async () => {
      await this.appointmentRepository.update(appointmentId, {
        status: AppointmentStatus.GOING_TO_ESTABLISHMENT
      });
    }, 1000); // 1 segundo de delay para dar tempo ao frontend processar

    return true;
  }

  /**
   * Confirma a devolução do pet com código
   */
  async confirmDelivery(appointmentId: string, code: string, driverNotes?: string): Promise<boolean> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId }
    });

    if (!appointment) {
      throw new Error('Agendamento não encontrado');
    }

    if (!appointment.deliveryCode) {
      throw new Error('Código de devolução não foi gerado para este agendamento');
    }

    if (appointment.deliveryCode !== code) {
      throw new Error('Código de devolução inválido');
    }

    if (appointment.deliveryConfirmedAt) {
      throw new Error('Devolução já foi confirmada anteriormente');
    }

    if (!appointment.pickupConfirmedAt) {
      throw new Error('Pet ainda não foi coletado');
    }

    // Primeiro atualiza para PET_DELIVERED
    await this.appointmentRepository.update(appointmentId, {
      deliveryConfirmedAt: new Date(),
      status: AppointmentStatus.PET_DELIVERED,
      driverNotes: driverNotes || appointment.driverNotes
    });

    // Automaticamente transiciona para COMPLETED
    setTimeout(async () => {
      await this.appointmentRepository.update(appointmentId, {
        status: AppointmentStatus.COMPLETED
      });
    }, 1000); // 1 segundo de delay para dar tempo ao frontend processar

    return true;
  }

  /**
   * Atualiza status do agendamento para diferentes etapas do transporte
   */
  async updateTransportStatus(appointmentId: string, status: AppointmentStatus): Promise<boolean> {
    const validTransportStatuses = [
      AppointmentStatus.DRIVER_ASSIGNED,
      AppointmentStatus.PICKUP_IN_PROGRESS,
      AppointmentStatus.PET_COLLECTED,
      AppointmentStatus.GOING_TO_ESTABLISHMENT,
      AppointmentStatus.IN_SERVICE,
      AppointmentStatus.DELIVERY_IN_PROGRESS,
      AppointmentStatus.PET_DELIVERED,
      AppointmentStatus.COMPLETED
    ];

    if (!validTransportStatuses.includes(status)) {
      throw new Error('Status inválido para transporte');
    }

    await this.appointmentRepository.update(appointmentId, { status });
    return true;
  }

  /**
   * Busca agendamentos que requerem transporte para um estabelecimento
   */
  async getTransportAppointments(businessId: string, date?: string): Promise<Appointment[]> {
    const query = this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('client.addresses', 'addresses')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .leftJoinAndSelect('appointment.business', 'business')
      .leftJoinAndSelect('business.address', 'businessAddress')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.requiresTransport = :requiresTransport', { requiresTransport: true });

    if (date) {
      query.andWhere('appointment.appointmentDate = :date', { date });
    }

    return query
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .getMany();
  }

  /**
   * Busca detalhes de um agendamento para o motorista
   */
  async getAppointmentForDriver(appointmentId: string): Promise<Appointment | null> {
    return this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('client.addresses', 'addresses')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .leftJoinAndSelect('appointment.business', 'business')
      .leftJoinAndSelect('business.address', 'businessAddress')
      .where('appointment.id = :appointmentId', { appointmentId })
      .andWhere('appointment.requiresTransport = :requiresTransport', { requiresTransport: true })
      .getOne();
  }

  /**
   * Busca agendamentos que estão em atendimento no estabelecimento
   */
  async getInServiceAppointments(businessId: string): Promise<Appointment[]> {
    return this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.client', 'client')
      .leftJoinAndSelect('appointment.pet', 'pet')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.businessId = :businessId', { businessId })
      .andWhere('appointment.status = :status', { status: AppointmentStatus.IN_SERVICE })
      .andWhere('appointment.requiresTransport = :requiresTransport', { requiresTransport: true })
      .orderBy('appointment.appointmentDate', 'ASC')
      .addOrderBy('appointment.appointmentTime', 'ASC')
      .getMany();
  }

  /**
   * Marca um agendamento como pronto para entrega (usado pelo estabelecimento)
   */
  async markReadyForDelivery(appointmentId: string, businessId: string): Promise<boolean> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId, businessId }
    });

    if (!appointment) {
      throw new Error('Agendamento não encontrado');
    }

    if (appointment.status !== AppointmentStatus.IN_SERVICE) {
      throw new Error('Agendamento não está em atendimento');
    }

    if (!appointment.requiresTransport) {
      throw new Error('Agendamento não requer transporte');
    }

    await this.appointmentRepository.update(appointmentId, {
      status: AppointmentStatus.DELIVERY_IN_PROGRESS
    });

    return true;
  }
} 