import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { BusinessFeedbackService } from './business-feedback.service';
import { CreateBusinessFeedbackDto } from './dto/create-business-feedback.dto';
import { RespondBusinessFeedbackDto } from './dto/respond-business-feedback.dto';
import { GetBusinessFeedbacksDto } from './dto/get-business-feedbacks.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('business-feedbacks')
export class BusinessFeedbackController {
  constructor(private readonly feedbackService: BusinessFeedbackService) {}

  // Business endpoints
  @Post()
  @UseGuards(JwtAuthGuard)
  async createFeedback(
    @Request() req,
    @Body() createFeedbackDto: CreateBusinessFeedbackDto
  ) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : (req.user.businessId || req.user.sub);
    return this.feedbackService.createFeedback(businessId, createFeedbackDto);
  }

  @Get('my-feedbacks')
  @UseGuards(JwtAuthGuard)
  async getMyFeedbacks(
    @Request() req,
    @Query() query: GetBusinessFeedbacksDto
  ) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : (req.user.businessId || req.user.sub);
    return this.feedbackService.getBusinessFeedbacks(businessId, query);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteFeedback(
    @Request() req,
    @Param('id') feedbackId: string
  ) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : (req.user.businessId || req.user.sub);
    await this.feedbackService.deleteFeedback(businessId, feedbackId);
    return { message: 'Feedback excluído com sucesso' };
  }

  // Admin endpoints
  @Get('admin/all')
  async getAllFeedbacks(@Query() query: GetBusinessFeedbacksDto) {
    return this.feedbackService.getAllFeedbacks(query);
  }

  @Get('admin/stats')
  async getFeedbackStats() {
    return this.feedbackService.getFeedbackStats();
  }

  @Get('admin/:id')
  async getFeedbackById(@Param('id') feedbackId: string) {
    return this.feedbackService.getFeedbackById(feedbackId);
  }

  @Patch('admin/:id/respond')
  async respondToFeedback(
    @Param('id') feedbackId: string,
    @Body() respondDto: RespondBusinessFeedbackDto
  ) {
    return this.feedbackService.respondToFeedback(feedbackId, respondDto);
  }
} 