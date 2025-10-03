import { IsEnum } from 'class-validator';
import { AppointmentStatus } from '../entities/appointment.entity';

export class UpdateTransportStatusDto {
  @IsEnum(AppointmentStatus)
  status: AppointmentStatus;
} 