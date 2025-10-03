import { Controller, Get, Query } from '@nestjs/common';
import { BreedsService } from './breeds.service';
import { PetType } from './entities/breed.entity';

@Controller('breeds')
export class BreedsController {
  constructor(private readonly breedsService: BreedsService) {}

  @Get()
  async getBreeds(@Query('petType') petType?: PetType) {
    return this.breedsService.getBreeds(petType);
  }

  @Get('types')
  async getPetTypes() {
    return this.breedsService.getPetTypes();
  }
} 