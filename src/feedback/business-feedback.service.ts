import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BusinessFeedback, FeedbackStatus } from './entities/business-feedback.entity';
import { Business } from '../businesses/entities/business.entity';
import { CreateBusinessFeedbackDto } from './dto/create-business-feedback.dto';
import { RespondBusinessFeedbackDto } from './dto/respond-business-feedback.dto';
import { GetBusinessFeedbacksDto } from './dto/get-business-feedbacks.dto';

@Injectable()
export class BusinessFeedbackService {
  constructor(
    @InjectRepository(BusinessFeedback)
    private readonly feedbackRepository: Repository<BusinessFeedback>,
    @InjectRepository(Business)
    private readonly businessRepository: Repository<Business>,
  ) {}

  // Business methods
  async createFeedback(businessId: string, createFeedbackDto: CreateBusinessFeedbackDto): Promise<BusinessFeedback> {
    // Verify business exists
    const business = await this.businessRepository.findOne({
      where: { id: businessId }
    });

    if (!business) {
      throw new NotFoundException('Negócio não encontrado');
    }

    const feedback = this.feedbackRepository.create({
      ...createFeedbackDto,
      businessId,
      status: FeedbackStatus.PENDENTE
    });

    const savedFeedback = await this.feedbackRepository.save(feedback);

    const createdFeedback = await this.feedbackRepository.findOne({
      where: { id: savedFeedback.id },
      relations: ['business']
    });

    if (!createdFeedback) {
      throw new NotFoundException('Erro ao criar feedback');
    }

    return createdFeedback;
  }

  async getBusinessFeedbacks(businessId: string, query: GetBusinessFeedbacksDto) {
    const { page = 1, limit = 10, type, status } = query;
    const skip = (page - 1) * limit;

    const queryBuilder = this.feedbackRepository
      .createQueryBuilder('feedback')
      .leftJoinAndSelect('feedback.business', 'business')
      .where('feedback.businessId = :businessId', { businessId })
      .orderBy('feedback.createdAt', 'DESC');

    if (type) {
      queryBuilder.andWhere('feedback.type = :type', { type });
    }

    if (status) {
      queryBuilder.andWhere('feedback.status = :status', { status });
    }

    const [feedbacks, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: feedbacks,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async deleteFeedback(businessId: string, feedbackId: string): Promise<void> {
    const feedback = await this.feedbackRepository.findOne({
      where: { id: feedbackId, businessId }
    });

    if (!feedback) {
      throw new NotFoundException('Feedback não encontrado');
    }

    // Only allow deletion if feedback is pending or rejected
    if (feedback.status === FeedbackStatus.EM_PROGRESSO || feedback.status === FeedbackStatus.RESOLVIDO) {
      throw new ForbiddenException('Não é possível excluir feedback em progresso ou resolvido');
    }

    await this.feedbackRepository.remove(feedback);
  }

  // Admin methods
  async getAllFeedbacks(query: GetBusinessFeedbacksDto) {
    const { page = 1, limit = 10, businessId, type, status } = query;
    const skip = (page - 1) * limit;

    const queryBuilder = this.feedbackRepository
      .createQueryBuilder('feedback')
      .leftJoinAndSelect('feedback.business', 'business')
      .orderBy('feedback.createdAt', 'DESC');

    if (businessId) {
      queryBuilder.andWhere('feedback.businessId = :businessId', { businessId });
    }

    if (type) {
      queryBuilder.andWhere('feedback.type = :type', { type });
    }

    if (status) {
      queryBuilder.andWhere('feedback.status = :status', { status });
    }

    const [feedbacks, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: feedbacks,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async respondToFeedback(feedbackId: string, respondDto: RespondBusinessFeedbackDto): Promise<BusinessFeedback> {
    const feedback = await this.feedbackRepository.findOne({
      where: { id: feedbackId },
      relations: ['business']
    });

    if (!feedback) {
      throw new NotFoundException('Feedback não encontrado');
    }

    feedback.status = respondDto.status;
    
    if (respondDto.adminResponse) {
      feedback.adminResponse = respondDto.adminResponse;
      feedback.respondedAt = new Date();
    }

    const updatedFeedback = await this.feedbackRepository.save(feedback);

    return updatedFeedback;
  }

  async getFeedbackById(feedbackId: string): Promise<BusinessFeedback> {
    const feedback = await this.feedbackRepository.findOne({
      where: { id: feedbackId },
      relations: ['business']
    });

    if (!feedback) {
      throw new NotFoundException('Feedback não encontrado');
    }

    return feedback;
  }

  async getFeedbackStats() {
    const total = await this.feedbackRepository.count();
    const pending = await this.feedbackRepository.count({
      where: { status: FeedbackStatus.PENDENTE }
    });
    const inProgress = await this.feedbackRepository.count({
      where: { status: FeedbackStatus.EM_PROGRESSO }
    });
    const resolved = await this.feedbackRepository.count({
      where: { status: FeedbackStatus.RESOLVIDO }
    });
    const denied = await this.feedbackRepository.count({
      where: { status: FeedbackStatus.NEGADO }
    });

    return {
      total,
      pending,
      inProgress,
      resolved,
      denied
    };
  }
} 