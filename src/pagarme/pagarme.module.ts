import { Module } from '@nestjs/common';
import { PagarmeService } from './pagarme.service';
import { PagarmeController } from './pagarme.controller';
import { BusinessesModule } from '../businesses/businesses.module';

@Module({
  imports: [BusinessesModule],
  controllers: [PagarmeController],
  providers: [PagarmeService],
  exports: [PagarmeService],
})
export class PagarmeModule {}
