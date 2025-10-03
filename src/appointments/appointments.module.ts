import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { ClientAppointmentsController } from './client-appointments.controller';
import { ClientAppointmentsService } from './client-appointments.service';
import { SlotHoldService } from './slot-hold.service';
import { ConfirmationCodesService } from './confirmation-codes.service';
import { DriverController } from './driver.controller';
import { DatabaseSetupService } from './database-setup.service';
import { Appointment } from './entities/appointment.entity';
import { Payout } from './entities/payout.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';
import { Pet } from '../pets/entities/pet.entity';
import { Service } from '../services/entities/service.entity';
import { BusinessOperatingHour } from '../businesses/entities/business-operating-hour.entity';
import { BusinessBreakTime } from '../businesses/entities/business-break-time.entity';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RedisModule } from '../redis/redis.module';
import { BusinessesModule } from '../businesses/businesses.module';
import { PagarmeModule } from '../pagarme/pagarme.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Appointment, Payout, Business, User, Pet, Service, BusinessOperatingHour, BusinessBreakTime]),
    ScheduleModule.forRoot(),
    AuthModule,
    forwardRef(() => NotificationsModule),
    RedisModule,
    BusinessesModule,
    PagarmeModule,
    PaymentsModule,
  ],
  controllers: [AppointmentsController, ClientAppointmentsController, DriverController],
  providers: [AppointmentsService, ClientAppointmentsService, SlotHoldService, ConfirmationCodesService, DatabaseSetupService],
  exports: [AppointmentsService, ClientAppointmentsService, SlotHoldService, ConfirmationCodesService],
})
export class AppointmentsModule {} 