import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index } from 'typeorm';
import { AdminNotice } from './admin-notice.entity';
import { Business } from '../../businesses/entities/business.entity';

@Entity('business_notices')
@Index(['businessId', 'noticeId'], { unique: true })
export class BusinessNotice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  businessId: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  business: Business;

  @Column()
  @Index()
  noticeId: string;

  @ManyToOne(() => AdminNotice, { onDelete: 'CASCADE' })
  notice: AdminNotice;

  @Column({ default: false })
  isRead: boolean;

  @Column({ type: 'timestamp', nullable: true })
  readAt: Date;

  @CreateDateColumn()
  createdAt: Date;
} 