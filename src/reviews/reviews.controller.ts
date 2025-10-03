import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { RespondReviewDto } from './dto/respond-review.dto';
import { GetReviewsDto } from './dto/get-reviews.dto';
import { ReportReviewDto } from './dto/report-review.dto';
import { ModerateReviewDto } from './dto/moderate-review.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async createReview(@Request() req, @Body() createReviewDto: CreateReviewDto) {
    return this.reviewsService.createReview(req.user.sub, createReviewDto);
  }

  @Get()
  async getReviews(@Query() getReviewsDto: GetReviewsDto) {
    return this.reviewsService.getReviews(getReviewsDto);
  }

  @Get('business/:businessId')
  async getBusinessReviews(
    @Param('businessId') businessId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.reviewsService.getBusinessReviews(businessId, page, limit);
  }

  @Get('business/:businessId/stats')
  async getBusinessRatingStats(@Param('businessId') businessId: string) {
    return this.reviewsService.getBusinessRatingStats(businessId);
  }

  @Get('pending')
  @UseGuards(JwtAuthGuard)
  async getPendingReviews(@Request() req) {
    return this.reviewsService.getPendingReviewsForUser(req.user.sub);
  }

  @Get('recent-completed')
  @UseGuards(JwtAuthGuard)
  async getMostRecentCompleted(@Request() req) {
    return this.reviewsService.getMostRecentCompletedAppointment(req.user.sub);
  }

  // Admin endpoints for moderation - MUST be before :id route
  @Get('reported')
  async getReportedReviews(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10
  ) {
    return this.reviewsService.getReportedReviews(page, limit);
  }

  @Get(':id')
  async getReviewById(@Param('id') id: string) {
    return this.reviewsService.getReviewById(id);
  }

  @Get('appointment/:appointmentId')
  async getReviewByAppointmentId(@Param('appointmentId') appointmentId: string) {
    return this.reviewsService.getReviewByAppointmentId(appointmentId);
  }

  @Patch(':id/respond')
  @UseGuards(JwtAuthGuard)
  async respondToReview(
    @Request() req,
    @Param('id') reviewId: string,
    @Body() respondReviewDto: RespondReviewDto
  ) {
    // Assumindo que req.user.businessId existe para business users
    const businessId = req.user.businessId || req.user.sub;
    return this.reviewsService.respondToReview(businessId, reviewId, respondReviewDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteReview(@Request() req, @Param('id') reviewId: string) {
    await this.reviewsService.deleteReview(reviewId, req.user.sub);
    return { message: 'Avaliação removida com sucesso' };
  }

  @Patch(':id/report')
  @UseGuards(JwtAuthGuard)
  async reportReview(
    @Request() req,
    @Param('id') reviewId: string,
    @Body() reportReviewDto: ReportReviewDto
  ) {
    const businessId = req.user.businessId || req.user.sub;
    await this.reviewsService.reportReview(businessId, reviewId, reportReviewDto);
    return { message: 'Avaliação reportada com sucesso' };
  }

  @Patch(':id/moderate')
  async moderateReview(
    @Param('id') reviewId: string,
    @Body() moderateReviewDto: ModerateReviewDto
  ) {
    const review = await this.reviewsService.moderateReview(reviewId, moderateReviewDto);
    return { 
      message: `Denúncia ${moderateReviewDto.accepted ? 'aceita' : 'rejeitada'} com sucesso`,
      review
    };
  }
} 