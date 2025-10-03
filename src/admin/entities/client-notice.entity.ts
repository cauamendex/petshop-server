import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index } from 'typeorm';
import { AdminNotice } from './admin-notice.entity';
import { User } from '../../users/entities/user.entity';

@Entity('client_notices')
@Index(['clientId', 'noticeId'], { unique: true })
export class ClientNotice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  clientId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  client: User;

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