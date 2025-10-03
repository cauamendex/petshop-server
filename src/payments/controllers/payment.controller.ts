import { Controller, Get, Query, Request, UseGuards, Param } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PaymentService } from '../services/payment.service';

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
  ) {}

  @Get('financial-overview')
  async getFinancialOverview(
    @Request() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const businessId = req.user.sub;
    
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    
    return this.paymentService.getFinancialOverview(businessId, start, end);
  }

  @Get('monthly-earnings-trend')
  async getMonthlyEarningsTrend(
    @Request() req,
    @Query('months') months?: string
  ) {
    const businessId = req.user.sub;
    const monthsCount = months ? parseInt(months) : 12;
    return this.paymentService.getMonthlyEarningsTrend(businessId, monthsCount);
  }

  @Get('category-earnings')
  async getCategoryEarnings(
    @Request() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const businessId = req.user.sub;
    
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    
    return this.paymentService.getCategoryEarnings(businessId, start, end);
  }

  @Get('history')
  async getPaymentHistory(
    @Request() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    const businessId = req.user.sub;
    
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const pageNum = page ? parseInt(page) : 1;
    const limitNum = limit ? parseInt(limit) : 10;
    
    return this.paymentService.getPaymentHistory(businessId, start, end, pageNum, limitNum);
  }

  @Get('available-balance')
  async getAvailableBalance(@Request() req) {
    const businessId = req.user.sub;
    return this.paymentService.getAvailableBalance(businessId);
  }

  @Get('debug/appointments-with-payments')
  async debugAppointmentsWithPayments(@Request() req) {
    const userId = req.user.sub;
    
    try {
      // Buscar appointments do usuário que têm paymentId
      const appointmentsWithPayments = await this.paymentService.getAppointmentsWithPayments(userId);
      
      return {
        success: true,
        data: appointmentsWithPayments,
        count: appointmentsWithPayments.length
      };
    } catch (error) {
      return {
        success: false,
        message: error.message || 'Erro ao buscar appointments com pagamentos'
      };
    }
  }

  @Get('by-appointment/:appointmentId')
  async getPaymentByAppointment(
    @Param('appointmentId') appointmentId: string,
    @Request() req
  ) {
    const userId = req.user.sub;
    
    try {
      const payment = await this.paymentService.findByAppointmentId(appointmentId);
      
      if (!payment) {
        return {
          success: false,
          message: 'Pagamento não encontrado para este agendamento'
        };
      }

      // Verificar se o usuário tem permissão para ver este pagamento
      if (payment.userId !== userId) {
        return {
          success: false,
          message: 'Acesso negado'
        };
      }

      return {
        success: true,
        data: payment
      };
    } catch (error) {
      return {
        success: false,
        message: error.message || 'Erro ao buscar dados do pagamento'
      };
    }
  }

  @Get('recent-transactions')
  async getRecentTransactions(@Request() req, @Query('limit') limit = '10') {
    const businessId = req.user.sub;
    return this.paymentService.getRecentTransactions(businessId, parseInt(limit));
  }

  @Get('business-stats')
  async getBusinessPaymentStats(
    @Request() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const businessId = req.user.sub;
    
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    
    return this.paymentService.getBusinessPaymentStats(businessId, start, end);
  }
} 