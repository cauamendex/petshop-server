import { IsNotEmpty, IsString, IsEnum, MaxLength } from 'class-validator';
import { FeedbackType } from '../entities/business-feedback.entity';

export class CreateBusinessFeedbackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description: string;

  @IsEnum(FeedbackType)
  @IsNotEmpty()
  type: FeedbackType;
} 