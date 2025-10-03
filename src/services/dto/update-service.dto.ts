import { IsString, IsOptional, IsEnum, IsInt, IsArray, ValidateNested, IsBoolean, Min, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceCategory } from '../../common/enums/service-category.enum';
import { ServicePriceDto } from './create-service.dto';

export class UpdateServiceDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(ServiceCategory)
  @IsOptional()
  category?: ServiceCategory;

  @IsInt()
  @IsOptional()
  @Min(1)
  durationMinutes?: number;

  @IsNumber()
  @IsOptional()
  @Min(0.1)
  maxDistance?: number;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePriceDto)
  @IsOptional()
  prices?: ServicePriceDto[];
} 