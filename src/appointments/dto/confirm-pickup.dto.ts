import { IsString, IsOptional } from 'class-validator';

export class ConfirmPickupDto {
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  driverNotes?: string;
} 