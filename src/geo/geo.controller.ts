import { Controller, Get, Query } from '@nestjs/common';
import { GeoService } from './geo.service';

@Controller('geo')
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get('coords')
  async getCoords(@Query('address') address: string) {
    if (!address) {
      return { success: false, error: 'Parâmetro "address" é obrigatório.' };
    }

    const coords = await this.geoService.getCoordsFromAddress(address);
    return { success: true, coords };
  }
}
