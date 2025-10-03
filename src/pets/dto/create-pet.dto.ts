import { IsString, IsNotEmpty, IsEnum, IsOptional, IsNumber, IsDate, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PetType } from '../entities/pet.entity';
import { PetSize } from '../../common/enums/pet-size.enum';

export class CreatePetDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(PetType)
  @IsNotEmpty()
  type: PetType;

  @IsEnum(PetSize)
  @IsNotEmpty()
  size: PetSize;

  @IsString()
  @IsOptional()
  breed?: string;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  birthDate?: Date;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  weight?: number;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  photoUrl?: string;
}

export class UploadPetImageDto {
  @IsString()
  @IsNotEmpty()
  base64: string;

  @IsString()
  @IsOptional()
  mimeType?: string;
}

export class UploadPetImageResponseDto {
  @IsString()
  url: string;
} 