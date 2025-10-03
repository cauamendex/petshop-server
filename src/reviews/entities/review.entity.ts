import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Business } from '../../businesses/entities/business.entity';
import { Appointment } from '../../appointments/entities/appointment.entity';

@Entity('reviews')
@Index(['businessId', 'isActive'])
@Index(['appointmentId'], { unique: true })
@Index(['isReported', 'reportAccepted'])
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int', width: 1 })
  rating: number; // 1 to 5 stars

  @Column({ type: 'text', nullable: true })
  comment?: string;

  @Column({ type: 'text', nullable: true })
  businessResponse?: string;

  @Column({ type: 'timestamp', nullable: true })
  businessResponseAt?: Date;

  @Column({ default: true })
  isActive: boolean;

  // Moderation fields
  @Column({ default: false })
  isReported: boolean;

  @Column({ type: 'text', nullable: true })
  reportReason?: string;

  @Column({ type: 'timestamp', nullable: true })
  reportedAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  @Column({ type: 'boolean', nullable: true })
  reportAccepted?: boolean; // null = pending, true = accepted, false = rejected

  // Relationships
  @Column('uuid')
  userId: string;

  @Column('uuid')
  businessId: string;

  @Column('uuid')
  appointmentId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @ManyToOne(() => Appointment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'appointmentId' })
  appointment: Appointment;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
} 