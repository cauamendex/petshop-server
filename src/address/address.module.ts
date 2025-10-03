import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Address } from './entities/address.entity';
import { User } from '../users/entities/user.entity';
import { AddressService } from './address.service';
import { AddressController } from './address.controller';
import { GeoModule } from '../geo/geo.module'; // Importamos o módulo Geo

@Module({
  imports: [TypeOrmModule.forFeature([Address, User]), GeoModule],
  controllers: [AddressController],
  providers: [AddressService],
  exports: [AddressService],
})
export class AddressModule {}
