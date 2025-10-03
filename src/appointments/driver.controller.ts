import { Controller, Get, Post, Param, Body, Query, UseGuards, Request } from '@nestjs/common';
import { ConfirmationCodesService } from './confirmation-codes.service';
import { ConfirmPickupDto } from './dto/confirm-pickup.dto';
import { ConfirmDeliveryDto } from './dto/confirm-delivery.dto';
import { UpdateTransportStatusDto } from './dto/update-transport-status.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('driver')
@UseGuards(JwtAuthGuard)
export class DriverController {
  constructor(
    private confirmationCodesService: ConfirmationCodesService,
  ) {}

  @Get('appointments')
  async getTransportAppointments(
    @Request() req,
    @Query('businessId') businessId: string,
    @Query('date') date?: string,
  ) {
    // TODO: Validar se o usuário é motorista do estabelecimento
    return this.confirmationCodesService.getTransportAppointments(businessId, date);
  }

  @Get('appointments/:id')
  async getAppointmentDetails(@Param('id') appointmentId: string) {
    const appointment = await this.confirmationCodesService.getAppointmentForDriver(appointmentId);
    if (!appointment) {
      throw new Error('Agendamento não encontrado ou não requer transporte');
    }
    return appointment;
  }

  @Post('appointments/:id/confirm-pickup')
  async confirmPickup(
    @Param('id') appointmentId: string,
    @Body() confirmPickupDto: ConfirmPickupDto,
  ) {
    const { code, driverNotes } = confirmPickupDto;
    await this.confirmationCodesService.confirmPickup(appointmentId, code, driverNotes);
    return { message: 'Coleta confirmada com sucesso' };
  }

  @Post('appointments/:id/confirm-delivery')
  async confirmDelivery(
    @Param('id') appointmentId: string,
    @Body() confirmDeliveryDto: ConfirmDeliveryDto,
  ) {
    const { code, driverNotes } = confirmDeliveryDto;
    await this.confirmationCodesService.confirmDelivery(appointmentId, code, driverNotes);
    return { message: 'Devolução confirmada com sucesso' };
  }

  @Post('appointments/:id/update-status')
  async updateTransportStatus(
    @Param('id') appointmentId: string,
    @Body() updateStatusDto: UpdateTransportStatusDto,
  ) {
    const { status } = updateStatusDto;
    await this.confirmationCodesService.updateTransportStatus(appointmentId, status);
    return { message: 'Status atualizado com sucesso' };
  }
} 