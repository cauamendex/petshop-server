import { IsDateString, IsString, IsOptional, IsBoolean, IsEnum, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DayOfWeek } from '../../businesses/entities/business-operating-hour.entity';

export class CreateBreakTimeDto {
  @IsDateString()
  date: string;

  @IsString()
  startTime: string;

  @IsString()
  endTime: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsArray()
  @IsEnum(DayOfWeek, { each: true })
  recurringDays?: DayOfWeek[];
} 