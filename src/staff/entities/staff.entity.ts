import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn, OneToOne } from 'typeorm';
import { Business } from '../../businesses/entities/business.entity';
import { User } from '../../users/entities/user.entity';

export enum StaffRole {
  DRIVER = 'driver',
  GROOMER = 'groomer',
  VETERINARIAN = 'veterinarian',
  RECEPTIONIST = 'receptionist',
  MANAGER = 'manager'
}

export enum StaffStatus {
  INVITED = 'invited',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended'
}

export enum StaffPermission {
  VIEW_APPOINTMENTS = 'view_appointments',
  MANAGE_APPOINTMENTS = 'manage_appointments',
  VIEW_CLIENTS = 'view_clients',
  MANAGE_CLIENTS = 'manage_clients',
  VIEW_SERVICES = 'view_services',
  MANAGE_SERVICES = 'manage_services',
  VIEW_FINANCES = 'view_finances',
  MANAGE_STAFF = 'manage_staff',
  TRANSPORT_ACCESS = 'transport_access'
}

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column()
  email: string;

  @Column({
    type: 'enum',
    enum: StaffRole
  })
  role: StaffRole;

  @Column({
    type: 'enum',
    enum: StaffStatus,
    default: StaffStatus.INVITED
  })
  status: StaffStatus;

  @Column('uuid')
  businessId: string;

  @Column('uuid', { nullable: true })
  userId: string;

  @Column({ nullable: true })
  inviteToken: string;

  @Column({ type: 'timestamp', nullable: true })
  invitedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  joinedAt: Date;

  @Column('simple-array')
  permissions: StaffPermission[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => Business, business => business.staff)
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @OneToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user: User;
} 