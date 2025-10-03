import { Controller, Get, Post, Patch, Param, Body, UseGuards, Request, Delete } from '@nestjs/common';
import { ServicesService } from './services.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  findAll() {
    return this.servicesService.findAll();
  }

  @Get('my-services')
  @UseGuards(JwtAuthGuard)
  findMyServices(@Request() req) {
    const businessId = req.user.sub;
    return this.servicesService.findByBusiness(businessId);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Request() req, @Body() createServiceDto: CreateServiceDto) {
    const businessId = req.user.sub;
    return this.servicesService.create(businessId, createServiceDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(@Request() req, @Param('id') id: string, @Body() updateServiceDto: UpdateServiceDto) {
    const businessId = req.user.sub;
    return this.servicesService.update(id, businessId, updateServiceDto);
  }

  @Patch(':id/toggle-status')
  @UseGuards(JwtAuthGuard)
  toggleStatus(@Request() req, @Param('id') id: string) {
    const businessId = req.user.sub;
    return this.servicesService.toggleStatus(id, businessId);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  delete(@Request() req, @Param('id') id: string) {
    const businessId = req.user.sub;
    return this.servicesService.delete(id, businessId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(id);
  }
} 