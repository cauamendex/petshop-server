import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessFeedbackController } from './business-feedback.controller';
import { BusinessFeedbackService } from './business-feedback.service';
import { BusinessFeedback } from './entities/business-feedback.entity';
import { Business } from '../businesses/entities/business.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([BusinessFeedback, Business]),
  ],
  controllers: [BusinessFeedbackController],
  providers: [BusinessFeedbackService],
  exports: [BusinessFeedbackService, TypeOrmModule],
})
export class BusinessFeedbackModule {} 