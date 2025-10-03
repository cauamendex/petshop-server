import { IsString, IsOptional } from 'class-validator';

export class ConfirmDeliveryDto {
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  driverNotes?: string;
} 