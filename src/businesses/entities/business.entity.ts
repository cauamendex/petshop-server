import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Address } from '../../address/entities/address.entity';
import { BusinessType } from '../../common/enums/business-type.enum';
import { Service } from '../../services/entities/service.entity';
import { BusinessOperatingHour } from './business-operating-hour.entity';
import { BusinessBreakTime } from './business-break-time.entity';

@Entity('businesses')
export class Business {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column()
  ownerName: string;

  @Column({ nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: BusinessType,
    default: BusinessType.PETSHOP,
  })
  type: BusinessType;

  @Column()
  email: string;

  @Column()
  password: string;

  @Column()
  phone: string;

  @Column({ nullable: true })
  logo: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isEmailVerified: boolean;

  @Column({ default: false })
  onboardingCompleted: boolean;

  @Column({ nullable: true })
  pagarmeRecipientId: string;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ default: 0 })
  reviewCount: number;

  @OneToOne(() => Address, (address) => address.business, { cascade: true })
  @JoinColumn()
  address: Address;

  @OneToMany(() => Service, (service) => service.business)
  services: Service[];

  @OneToMany(
    () => BusinessOperatingHour,
    (operatingHour) => operatingHour.business,
    { cascade: true },
  )
  operatingHours: BusinessOperatingHour[];

  @OneToMany(() => BusinessBreakTime, (breakTime) => breakTime.business, {
    cascade: true,
  })
  breakTimes: BusinessBreakTime[];

  @OneToMany('Staff', 'business')
  staff: any[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
