import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, ManyToMany, JoinTable } from 'typeorm';
import { Business } from '../../businesses/entities/business.entity';
import { User } from '../../users/entities/user.entity';
import { Pet } from '../../pets/entities/pet.entity';
import { Service } from '../../services/entities/service.entity';
import { Payment } from '../../payments/entities/payment.entity';

export enum AppointmentStatus {
  PENDING = 'pending',  // Slot em hold (pré-reserva por 5 min)
  CONFIRMED = 'confirmed',  // Pagamento confirmado
  DRIVER_ASSIGNED = 'driver_assigned',  // Motorista designado
  PICKUP_IN_PROGRESS = 'pickup_in_progress',  // Indo buscar o pet
  PET_COLLECTED = 'pet_collected',  // Pet coletado
  GOING_TO_ESTABLISHMENT = 'going_to_establishment',  // Indo até o estabelecimento
  IN_SERVICE = 'in_service',  // Em atendimento  
  DELIVERY_IN_PROGRESS = 'delivery_in_progress',  // Indo devolver o pet
  GOING_TO_YOU = 'going_to_you',  // Indo até você (legacy)
  PET_DELIVERED = 'pet_delivered',  // Pet entregue
  COMPLETED = 'completed',  // Concluído
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show'
}

export enum PaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  REFUNDED = 'refunded'
}

export enum AppointmentType {
  CLIENT_REQUEST = 'client_request',
  OWNER_BREAK_TIME = 'owner_break_time'
}

@Entity('appointments')
export class Appointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  appointmentDate: Date;

  @Column({ type: 'time' })
  appointmentTime: string;

  @Column({ type: 'int' })
  durationMinutes: number;

  @Column({
    type: 'enum',
    enum: AppointmentType,
    default: AppointmentType.CLIENT_REQUEST
  })
  type: AppointmentType;

  @Column({
    type: 'enum',
    enum: AppointmentStatus,
    default: AppointmentStatus.PENDING
  })
  status: AppointmentStatus;

  // ==================== PAYMENT RELATION ====================
  // Nova referência ao pagamento
  @ManyToOne(() => Payment, payment => payment.id, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'paymentId' })
  payment: Payment;

  @Column({ nullable: true })
  paymentId: string;
  // ===========================================================

  // ==================== LEGACY PAYMENT FIELDS ====================
  // ATENÇÃO: Estes campos serão removidos em migration futura
  // Mantidos temporariamente para migração gradual sem downtime
  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING
  })
  paymentStatus: PaymentStatus;

  @Column({ 
    type: 'decimal', 
    precision: 10, 
    scale: 2, 
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => parseFloat(value) || 0
    }
  })
  totalAmount: number;
  // ================================================================

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string;

  // Campos para sistema de hold/pré-reserva
  @Column({ type: 'timestamp', nullable: true })
  holdExpiresAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  holdByClientId: string | null;

  @Column({ type: 'boolean', default: false })
  isHold: boolean;

  // Campos para sistema de códigos de confirmação (taxi dog)
  @Column({ type: 'varchar', length: 4, nullable: true })
  pickupCode: string | null;

  @Column({ type: 'varchar', length: 4, nullable: true })
  deliveryCode: string | null;

  @Column({ type: 'timestamp', nullable: true })
  pickupConfirmedAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  deliveryConfirmedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  driverNotes: string | null;

  @Column({ type: 'boolean', default: false })
  requiresTransport: boolean;

  @ManyToOne(() => Business, business => business.id, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @Column()
  businessId: string;

  @ManyToOne(() => User, user => user.id, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'clientId' })
  client: User;

  @Column({ nullable: true })
  clientId: string;

  // Múltiplos pets por agendamento
  @ManyToMany(() => Pet)
  @JoinTable({
    name: 'appointment_pets',
    joinColumn: { name: 'appointmentId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'petId', referencedColumnName: 'id' }
  })
  pets: Pet[];

  // Múltiplos serviços por agendamento
  @ManyToMany(() => Service)
  @JoinTable({
    name: 'appointment_services',
    joinColumn: { name: 'appointmentId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'serviceId', referencedColumnName: 'id' }
  })
  services: Service[];

  // Campos legacy para compatibilidade (deprecados)
  @Column({ nullable: true })
  petId: string;

  @Column({ nullable: true })
  serviceId: string;

  // Relacionamentos legacy para compatibilidade (deprecados)
  @ManyToOne(() => Pet, pet => pet.id, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'petId' })
  pet: Pet;

  @ManyToOne(() => Service, service => service.id, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'serviceId' })
  service: Service;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date;

  @Column({ type: 'boolean', default: false })
  reviewRequested: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
} 