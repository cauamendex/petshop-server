import { IsOptional, IsEnum, IsNumber, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { FeedbackType, FeedbackStatus } from '../entities/business-feedback.entity';

export class GetBusinessFeedbacksDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  limit?: number = 10;

  @IsOptional()
  @IsUUID()
  businessId?: string;

  @IsOptional()
  @IsEnum(FeedbackType)
  type?: FeedbackType;

  @IsOptional()
  @IsEnum(FeedbackStatus)
  status?: FeedbackStatus;
} 