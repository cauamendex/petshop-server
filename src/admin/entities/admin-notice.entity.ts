import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum AdminNoticeAudience {
  ALL_USERS = 'all_users',
  BUSINESSES = 'businesses', 
  CLIENTS = 'clients'
}

export enum AdminNoticeStatus {
  DRAFT = 'draft',
  SENT = 'sent'
}

@Entity('admin_notices')
export class AdminNotice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column('text')
  body: string;

  @Column({
    type: 'enum',
    enum: AdminNoticeAudience,
    default: AdminNoticeAudience.ALL_USERS
  })
  audience: AdminNoticeAudience;

  @Column({
    type: 'enum',
    enum: AdminNoticeStatus,
    default: AdminNoticeStatus.DRAFT
  })
  status: AdminNoticeStatus;

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
} 