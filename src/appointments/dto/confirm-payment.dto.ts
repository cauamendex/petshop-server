import { IsUUID, IsOptional, IsString, IsBoolean } from 'class-validator';

export class ConfirmPaymentDto {
  @IsUUID(4, { message: 'appointmentId deve ser um UUID válido' })
  appointmentId: string;

  @IsOptional()
  @IsString({ message: 'paymentReference deve ser uma string válida' })
  paymentReference?: string;

  @IsOptional()
  @IsString({ message: 'notes deve ser uma string válida' })
  notes?: string;

  @IsOptional()
  @IsBoolean({ message: 'requiresTransport deve ser um boolean válido' })
  requiresTransport?: boolean;
} 