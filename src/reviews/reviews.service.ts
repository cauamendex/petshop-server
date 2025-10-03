import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, IsNull, Not } from 'typeorm';
import { Review } from './entities/review.entity';
import { Appointment, AppointmentStatus } from '../appointments/entities/appointment.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { RespondReviewDto } from './dto/respond-review.dto';
import { GetReviewsDto } from './dto/get-reviews.dto';
import { ReportReviewDto } from './dto/report-review.dto';
import { ModerateReviewDto } from './dto/moderate-review.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notifications.entity';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private reviewRepository: Repository<Review>,
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private notificationsService: NotificationsService,
  ) {}

  async createReview(userId: string, createReviewDto: CreateReviewDto): Promise<Review> {
    const { appointmentId, rating, comment } = createReviewDto;

    // Verificar se o agendamento existe e pertence ao usuário
    const appointment = await this.appointmentRepository.findOne({
      where: { id: appointmentId, clientId: userId },
      relations: ['business', 'client'],
    });

    if (!appointment) {
      throw new NotFoundException('Agendamento não encontrado');
    }

    // Verificar se o agendamento foi concluído
    if (appointment.status !== AppointmentStatus.COMPLETED) {
      throw new BadRequestException('Só é possível avaliar agendamentos concluídos');
    }

    // Verificar se já existe uma avaliação para este agendamento
    const existingReview = await this.reviewRepository.findOne({
      where: { appointmentId },
    });

    if (existingReview) {
      throw new BadRequestException('Este agendamento já foi avaliado');
    }

    // Criar a avaliação
    const review = this.reviewRepository.create({
      userId,
      businessId: appointment.businessId,
      appointmentId,
      rating,
      comment,
    });

    const savedReview = await this.reviewRepository.save(review);

    // Marcar o agendamento como review solicitada
    appointment.reviewRequested = true;
    await this.appointmentRepository.save(appointment);

    // Atualizar o rating médio do negócio
    await this.updateBusinessRating(appointment.businessId);

    // Enviar notificação para o negócio (assumindo que há um usuário owner do business)
    await this.notificationsService.sendNotificationToUser(
      appointment.businessId, // Assumindo que business tem um userId associado
      NotificationType.STATUS_UPDATE,
      'Nova Avaliação Recebida',
      `${appointment.client.name} avaliou seu serviço com ${rating} estrelas`,
      {
        reviewId: savedReview.id,
        appointmentId,
        rating: rating.toString(),
      },
      appointmentId
    );

    const createdReview = await this.reviewRepository.findOne({
      where: { id: savedReview.id },
      relations: ['user', 'business', 'appointment'],
    });

    if (!createdReview) {
      throw new NotFoundException('Erro ao criar avaliação');
    }

    return createdReview;
  }

  async respondToReview(businessId: string, reviewId: string, respondReviewDto: RespondReviewDto): Promise<Review> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId, businessId },
      relations: ['user'],
    });

    if (!review) {
      throw new NotFoundException('Avaliação não encontrada');
    }

    if (review.businessResponse) {
      throw new BadRequestException('Esta avaliação já foi respondida');
    }

    review.businessResponse = respondReviewDto.businessResponse;
    review.businessResponseAt = new Date();

    const updatedReview = await this.reviewRepository.save(review);

    // Enviar notificação para o cliente
    await this.notificationsService.sendNotificationToUser(
      review.userId,
      NotificationType.STATUS_UPDATE,
      'Resposta da sua Avaliação',
      'O estabelecimento respondeu sua avaliação',
      {
        reviewId: review.id,
        businessResponse: respondReviewDto.businessResponse,
      }
    );

    return updatedReview;
  }

  async getReviews(getReviewsDto: GetReviewsDto) {
    const { page = 1, limit = 10, businessId, minRating, maxRating, search } = getReviewsDto;
    const skip = (page - 1) * limit;

    const queryBuilder: SelectQueryBuilder<Review> = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.user', 'user')
      .leftJoinAndSelect('review.business', 'business')
      .leftJoinAndSelect('review.appointment', 'appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('review.isActive = :isActive', { isActive: true })
      .andWhere('(review.reportAccepted IS NULL OR review.reportAccepted = :reportAccepted)', { reportAccepted: false })
      .orderBy('review.createdAt', 'DESC');

    if (businessId) {
      queryBuilder.andWhere('review.businessId = :businessId', { businessId });
    }

    if (minRating) {
      queryBuilder.andWhere('review.rating >= :minRating', { minRating });
    }

    if (maxRating) {
      queryBuilder.andWhere('review.rating <= :maxRating', { maxRating });
    }

    if (search) {
      queryBuilder.andWhere(
        '(review.comment ILIKE :search OR user.name ILIKE :search)',
        { search: `%${search}%` }
      );
    }

    const [reviews, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: reviews,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getBusinessReviews(businessId: string, page: number = 1, limit: number = 10) {
    return this.getReviews({ businessId, page, limit });
  }

  async getReviewById(reviewId: string): Promise<Review> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
      relations: ['user', 'business', 'appointment', 'appointment.service'],
    });

    if (!review) {
      throw new NotFoundException('Avaliação não encontrada');
    }

    return review;
  }

  async getReviewByAppointmentId(appointmentId: string): Promise<Review | null> {
    const review = await this.reviewRepository.findOne({
      where: { appointmentId, isActive: true },
      relations: ['user', 'business', 'appointment'],
    });

    return review;
  }

  async getBusinessRatingStats(businessId: string) {
    const reviews = await this.reviewRepository.find({
      where: { businessId, isActive: true },
    });

    if (reviews.length === 0) {
      return {
        averageRating: 0,
        totalReviews: 0,
        ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        hasEnoughReviews: false,
      };
    }

    const totalRating = reviews.reduce((sum, review) => sum + review.rating, 0);
    const averageRating = totalRating / reviews.length;

    const ratingDistribution = reviews.reduce((dist, review) => {
      dist[review.rating] = (dist[review.rating] || 0) + 1;
      return dist;
    }, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });

    return {
      averageRating: Math.round(averageRating * 10) / 10, // Round to 1 decimal
      totalReviews: reviews.length,
      ratingDistribution,
      hasEnoughReviews: reviews.length >= 10,
    };
  }

  async getPendingReviewsForUser(userId: string) {
    // Buscar agendamentos concluídos que ainda não foram avaliados
    const completedAppointments = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoin('reviews', 'review', 'review.appointmentId = appointment.id')
      .leftJoinAndSelect('appointment.business', 'business')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.clientId = :userId', { userId })
      .andWhere('appointment.status = :status', { status: AppointmentStatus.COMPLETED })
      .andWhere('review.id IS NULL') // Não tem review
      .orderBy('appointment.updatedAt', 'DESC')
      .getMany();

    return completedAppointments;
  }

  async getMostRecentCompletedAppointment(userId: string) {
    const appointment = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoin('reviews', 'review', 'review.appointmentId = appointment.id')
      .leftJoinAndSelect('appointment.business', 'business')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('appointment.clientId = :userId', { userId })
      .andWhere('appointment.status = :status', { status: AppointmentStatus.COMPLETED })
      .andWhere('review.id IS NULL') // Não tem review
      .orderBy('appointment.updatedAt', 'DESC')
      .getOne();

    return appointment;
  }

  private async updateBusinessRating(businessId: string) {
    const stats = await this.getBusinessRatingStats(businessId);
    
    // Atualizar o campo rating na tabela business
    await this.businessRepository.update(businessId, {
      rating: stats.averageRating,
      reviewCount: stats.totalReviews,
    });
  }

  async deleteReview(reviewId: string, userId: string): Promise<void> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId, userId },
    });

    if (!review) {
      throw new NotFoundException('Avaliação não encontrada');
    }

    // Soft delete
    review.isActive = false;
    await this.reviewRepository.save(review);

    // Atualizar rating do negócio
    await this.updateBusinessRating(review.businessId);
  }

  async reportReview(businessId: string, reviewId: string, reportReviewDto: ReportReviewDto): Promise<void> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId, businessId },
    });

    if (!review) {
      throw new NotFoundException('Avaliação não encontrada ou não pertence a este negócio');
    }

    if (review.isReported) {
      throw new BadRequestException('Esta avaliação já foi denunciada');
    }

    review.isReported = true;
    review.reportReason = reportReviewDto.reason;
    review.reportedAt = new Date();
    await this.reviewRepository.save(review);
  }

  async getReportedReviews(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const queryBuilder = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.user', 'user')
      .leftJoinAndSelect('review.business', 'business')
      .leftJoinAndSelect('review.appointment', 'appointment')
      .leftJoinAndSelect('appointment.service', 'service')
      .where('review.isReported = :isReported', { isReported: true })
      .andWhere('review.reportAccepted IS NULL') // Only pending reports
      .orderBy('review.reportedAt', 'DESC');

    const [reviews, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: reviews,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async moderateReview(reviewId: string, moderateReviewDto: ModerateReviewDto): Promise<Review> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId, isReported: true, reportAccepted: IsNull() },
      relations: ['user', 'business'],
    });

    if (!review) {
      throw new NotFoundException('Avaliação denunciada não encontrada ou já foi moderada');
    }

    review.reportAccepted = moderateReviewDto.accepted;
    review.reviewedAt = new Date();

    const updatedReview = await this.reviewRepository.save(review);

    // If report is accepted, update business rating
    if (moderateReviewDto.accepted) {
      await this.updateBusinessRating(review.businessId);
    }

    return updatedReview;
  }
} 