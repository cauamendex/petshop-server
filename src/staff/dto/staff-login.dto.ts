import { IsEmail, IsString, IsOptional, IsUUID } from 'class-validator';

export class StaffLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsUUID()
  businessId?: string;
} 