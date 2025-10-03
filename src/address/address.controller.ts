import {
  Controller,
  Get,
  Post,
  Body,
  Delete,
  Patch,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AddressService } from './address.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('addresses')
@UseGuards(JwtAuthGuard)
export class AddressController {
  constructor(private readonly addressService: AddressService) {}

  @Post()
  create(
    @Request() req: { user: { id: string } },
    @Body() createAddressDto: CreateAddressDto,
  ) {
    return this.addressService.create(req.user.id, createAddressDto);
  }

  @Get()
  findAll(@Request() req: { user: { id: string } }) {
    return this.addressService.findAll(req.user.id);
  }

  @Get(':id')
  findOne(@Request() req: { user: { id: string } }, @Param('id') id: string) {
    return this.addressService.findOne(req.user.id, id);
  }

  @Patch(':id')
  update(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() updateAddressDto: CreateAddressDto,
  ) {
    return this.addressService.update(req.user.id, id, updateAddressDto);
  }

  @Patch(':id/primary')
  setPrimary(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.addressService.setPrimary(req.user.id, id);
  }

  @Delete(':id')
  remove(@Request() req: { user: { id: string } }, @Param('id') id: string) {
    return this.addressService.remove(req.user.id, id);
  }
}
