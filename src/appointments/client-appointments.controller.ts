import { Controller, Get, Post, Body, Query, UseGuards, Request, Param, Delete, Patch, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ClientAppointmentsService } from './client-appointments.service';
import { SlotHoldService } from './slot-hold.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { HoldSlotDto } from './dto/hold-slot.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { GetAvailableSlotsDto } from './dto/get-available-slots.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AppointmentsService } from './appointments.service';

@Controller('client/appointments')
@UseGuards(JwtAuthGuard)
export class ClientAppointmentsController {
  constructor(
    private readonly clientAppointmentsService: ClientAppointmentsService,
    private readonly slotHoldService: SlotHoldService,
    private readonly appointmentsService: AppointmentsService,
  ) {}

  @Post()
  async createAppointment(
    @Body() createAppointmentDto: CreateAppointmentDto,
    @Request() req,
  ) {
    const clientId = req.user.sub;
    return this.clientAppointmentsService.createAppointment(clientId, createAppointmentDto);
  }

  @Post('hold-slot')
  async holdSlot(
    @Body() holdSlotDto: HoldSlotDto,
    @Request() req,
  ) {
    const clientId = req.user.sub;
    return this.slotHoldService.holdSlot(clientId, holdSlotDto);
  }

  @Post('confirm-payment')
  async confirmPayment(
    @Body() confirmPaymentDto: ConfirmPaymentDto,
    @Request() req,
  ) {
    const clientId = req.user.sub;
    return this.slotHoldService.confirmPayment(
      clientId, 
      confirmPaymentDto.appointmentId, 
      confirmPaymentDto.paymentReference,
      confirmPaymentDto.requiresTransport
    );
  }

  @Get('time-remaining/:appointmentId')
  async getTimeRemaining(
    @Param('appointmentId') appointmentId: string,
    @Request() req,
  ) {
    const clientId = req.user.sub;
    return this.slotHoldService.getTimeRemaining(clientId, appointmentId);
  }

  @Delete('release-hold/:appointmentId')
  async releaseHold(
    @Param('appointmentId') appointmentId: string,
    @Request() req,
  ) {
    const clientId = req.user.sub;
    await this.slotHoldService.releaseHold(clientId, appointmentId);
    return { message: 'Hold released successfully' };
  }

  @Get()
  async getClientAppointments(@Request() req) {
    const clientId = req.user.sub;
    return this.clientAppointmentsService.getClientAppointments(clientId);
  }

  @Get('available-slots')
  async getAvailableSlots(@Query() query: GetAvailableSlotsDto) {
    return this.clientAppointmentsService.getAvailableSlots(
      query.businessId,
      query.date,
      query.durationMinutes
    );
  }

  @Get(':id')
  async getAppointment(@Param('id') id: string, @Request() req) {
    const clientId = req.user.sub;
    return this.clientAppointmentsService.getClientAppointment(clientId, id);
  }

  @Post('process-payment/card')
  async processPaymentWithCard(
    @Request() req,
    @Body() paymentData: {
      appointmentId: string;
      cardNumber: string;
      expiryDate: string;
      cvv: string;
      cardholderName: string;
      requiresTransport?: boolean;
      customerData: {
        name: string;
        email: string;
        document: string;
        document_type: 'cpf' | 'cnpj';
        phone?: string;
      };
    }
  ) {
    const userId = req.user.sub;
    
    try {
      // Update appointment with transport if needed
      if (paymentData.requiresTransport !== undefined) {
        await this.appointmentsService.updateAppointmentTransport(
          paymentData.appointmentId,
          paymentData.requiresTransport
        );
      }

      const result = await this.appointmentsService.confirmPaymentWithCard(
        paymentData.appointmentId,
        paymentData
      );

      if (result.success) {
        return result;
      } else {
        return {
          success: false,
          error: {
            message: result.error || 'Erro ao processar pagamento'
          }
        };
      }
    } catch (error) {
      return {
        success: false,
        error: {
          message: error.message || 'Erro interno ao processar pagamento'
        }
      };
    }
  }

  @Post('process-payment/pix')
  async processPaymentWithPix(
    @Request() req,
    @Body() paymentData: {
      appointmentId: string;
      requiresTransport?: boolean;
      customerData: {
        name: string;
        email: string;
        document: string;
        document_type: 'cpf' | 'cnpj';
        phone?: string;
      };
    }
  ) {
    const userId = req.user.sub;
    
    try {
      // Update appointment with transport if needed
      if (paymentData.requiresTransport !== undefined) {
        await this.appointmentsService.updateAppointmentTransport(
          paymentData.appointmentId,
          paymentData.requiresTransport
        );
      }

      const result = await this.appointmentsService.confirmPaymentWithPix(
        paymentData.appointmentId,
        paymentData.customerData
      );

      if (result.success) {
        return {
          success: true,
          data: {
            paymentId: result.paymentId,
            qrCode: result.qrCode,
            pixCode: result.pixCode,
            expiresAt: result.expiresAt,
            message: 'PIX gerado com sucesso'
          }
        };
      } else {
        return {
          success: false,
          error: {
            message: result.error || 'Erro ao gerar PIX'
          }
        };
      }
    } catch (error) {
      return {
        success: false,
        error: {
          message: error.message || 'Erro interno ao gerar PIX'
        }
      };
    }
  }

  @Get('payment-status/:paymentId')
  async checkPaymentStatus(
    @Request() req,
    @Param('paymentId') paymentId: string
  ) {
    try {
      const result = await this.appointmentsService.checkPaymentStatus(paymentId);
      
      return {
        success: true,
        data: result
      };
    } catch (error) {
      return {
        success: false,
        error: {
          message: error.message || 'Erro ao verificar status do pagamento'
        }
      };
    }
  }

  @Patch(':id/awaiting-payment')
  async setAppointmentAwaitingPayment(
    @Request() req,
    @Param('id') appointmentId: string,
  ) {
    try {
      await this.appointmentsService.setAppointmentAwaitingPayment(appointmentId);
      
      return {
        success: true,
        message: 'Status do agendamento atualizado para aguardando pagamento',
      };
    } catch (error) {
      console.error('Erro ao atualizar status do agendamento:', error);
      throw new BadRequestException(
        error.message || 'Erro ao atualizar status do agendamento'
      );
    }
  }
} 