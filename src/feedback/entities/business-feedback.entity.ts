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
import { Business } from '../../businesses/entities/business.entity';

export enum FeedbackType {
  REQUISICAO = 'Requisição',
  RECLAMACAO = 'Reclamação',
  AVALIACAO = 'Avaliação',
  SUGESTAO = 'Sugestão'
}

export enum FeedbackStatus {
  PENDENTE = 'Pendente',
  EM_PROGRESSO = 'Em progresso',
  RESOLVIDO = 'Resolvido',
  NEGADO = 'Negado'
}

@Entity('business_feedbacks')
@Index(['businessId', 'status'])
@Index(['type', 'status'])
export class BusinessFeedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column('text')
  description: string;

  @Column({
    type: 'enum',
    enum: FeedbackType,
    default: FeedbackType.REQUISICAO
  })
  type: FeedbackType;

  @Column({
    type: 'enum',
    enum: FeedbackStatus,
    default: FeedbackStatus.PENDENTE
  })
  status: FeedbackStatus;

  @Column('text', { nullable: true })
  adminResponse?: string;

  @Column({ type: 'timestamp', nullable: true })
  respondedAt?: Date;

  @Column('uuid')
  businessId: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'businessId' })
  business: Business;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
} 