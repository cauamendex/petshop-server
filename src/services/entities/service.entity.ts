import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  DeleteDateColumn,
} from 'typeorm';
import { Business } from '../../businesses/entities/business.entity';
import { ServiceCategory } from '../../common/enums/service-category.enum';
import { ServicePrice } from './service-price.entity';

@Entity('services')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ServiceCategory,
  })
  category: ServiceCategory;

  @Column({ type: 'int', nullable: true })
  durationMinutes: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  maxDistance: number;

  @Column({ default: true })
  isActive: boolean;

  @ManyToOne(() => Business, (business) => business.services, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @Column()
  businessId: string;

  @OneToMany(() => ServicePrice, (servicePrice) => servicePrice.service, {
    cascade: true,
  })
  prices: ServicePrice[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @DeleteDateColumn()
  deletedAt: Date;
}
