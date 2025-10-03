import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { Business } from './entities/business.entity';
import { BusinessOperatingHour } from './entities/business-operating-hour.entity';
import { BusinessBreakTime } from './entities/business-break-time.entity';
import { Address } from '../address/entities/address.entity';
import { RedisModule } from '../redis/redis.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Business, BusinessOperatingHour, BusinessBreakTime, Address]),
    RedisModule,
    StorageModule,
  ],
  controllers: [BusinessesController],
  providers: [BusinessesService],
  exports: [BusinessesService, TypeOrmModule],
})
export class BusinessesModule {} 