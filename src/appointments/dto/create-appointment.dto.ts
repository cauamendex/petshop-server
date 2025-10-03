import { IsDateString, IsString, IsOptional, IsUUID, IsNumber, IsEnum, IsArray, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';
import { PaymentStatus } from '../entities/appointment.entity';

export class CreateAppointmentDto {
  @IsDateString({}, { message: 'appointmentDate deve ser uma data válida no formato YYYY-MM-DD' })
  appointmentDate: string;

  @IsString({ message: 'appointmentTime deve ser uma string válida no formato HH:MM' })
  appointmentTime: string;

  @Transform(({ value }) => Number(value))
  @IsNumber({}, { message: 'durationMinutes deve ser um número válido' })
  durationMinutes: number;

  @IsUUID(4, { message: 'businessId deve ser um UUID válido' })
  businessId: string;

  @IsArray({ message: 'petIds deve ser um array' })
  @IsUUID(4, { each: true, message: 'Cada petId deve ser um UUID válido. Verifique se você tem pets cadastrados.' })
  petIds: string[];

  @IsArray({ message: 'serviceIds deve ser um array' })
  @IsUUID(4, { each: true, message: 'Cada serviceId deve ser um UUID válido' })
  serviceIds: string[];

  @Transform(({ value }) => Number(value))
  @IsNumber({}, { message: 'totalAmount deve ser um número válido' })
  totalAmount: number;

  @IsOptional()
  @IsString({ message: 'notes deve ser uma string válida' })
  notes?: string;

  @IsOptional()
  @IsEnum(PaymentStatus, { message: 'paymentStatus deve ser um valor válido do enum PaymentStatus' })
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsBoolean({ message: 'requiresTransport deve ser um boolean válido' })
  requiresTransport?: boolean;

  // Campos legacy para compatibilidade (deprecados)
  @IsOptional()
  @IsUUID(4, { message: 'petId deve ser um UUID válido (campo legacy)' })
  petId?: string;
} 