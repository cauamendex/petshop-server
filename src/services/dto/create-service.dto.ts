import { IsString, IsNotEmpty, IsEnum, IsOptional, IsInt, IsArray, ValidateNested, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceCategory } from '../../common/enums/service-category.enum';
import { PetSize } from '../../common/enums/pet-size.enum';

export class ServicePriceDto {
  @IsEnum(PetSize)
  @IsNotEmpty()
  petSize: PetSize;

  @IsNumber()
  @Min(0)
  price: number;
}

export class CreateServiceDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(ServiceCategory)
  @IsNotEmpty()
  category: ServiceCategory;

  @IsInt()
  @IsOptional()
  @Min(1)
  durationMinutes?: number;

  @IsNumber()
  @IsOptional()
  @Min(0.1)
  maxDistance?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePriceDto)
  prices: ServicePriceDto[];
} 