import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { PaymentService } from './services/payment.service';
import { PaymentController } from './controllers/payment.controller';
import { Appointment } from '../appointments/entities/appointment.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Appointment]),
  ],
  controllers: [
    PaymentController,
  ],
  providers: [
    PaymentService,
  ],
  exports: [
    PaymentService,
  ],
})
export class PaymentsModule {} 