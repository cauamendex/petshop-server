import { IsDateString, IsUUID, IsNumber } from 'class-validator';
import { Transform } from 'class-transformer';

export class GetAvailableSlotsDto {
  @IsUUID()
  businessId: string;

  @IsDateString()
  date: string;

  @Transform(({ value }) => Number(value))
  @IsNumber()
  durationMinutes: number;
} 