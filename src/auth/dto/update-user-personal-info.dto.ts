import { IsString, IsOptional, IsDateString } from 'class-validator';

export class UpdateUserPersonalInfoDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsDateString()
  @IsOptional()
  birthDate?: string;
} 