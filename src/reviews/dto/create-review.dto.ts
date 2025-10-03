import { IsInt, IsString, IsOptional, IsUUID, Min, Max } from 'class-validator';

export class CreateReviewDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @IsOptional()
  comment?: string;

  @IsUUID()
  appointmentId: string;
} 