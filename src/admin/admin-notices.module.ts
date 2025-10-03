import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminNoticesService } from './admin-notices.service';
import { AdminNoticesController, BusinessNoticesController, ClientNoticesController } from './admin-notices.controller';
import { AdminNotice } from './entities/admin-notice.entity';
import { BusinessNotice } from './entities/business-notice.entity';
import { ClientNotice } from './entities/client-notice.entity';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminNotice,
      BusinessNotice,
      ClientNotice,
      Business,
      User
    ])
  ],
  controllers: [AdminNoticesController, BusinessNoticesController, ClientNoticesController],
  providers: [AdminNoticesService],
  exports: [AdminNoticesService]
})
export class AdminNoticesModule {} 