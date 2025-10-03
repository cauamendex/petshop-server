import { IsString, IsEnum, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';
import { FeedbackStatus } from '../entities/business-feedback.entity';

export class RespondBusinessFeedbackDto {
  @IsEnum(FeedbackStatus)
  @IsNotEmpty()
  status: FeedbackStatus;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  adminResponse?: string;
} 