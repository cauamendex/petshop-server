import { Controller, Get, Param, Patch, Body, Query, UseGuards, Request, Post, Delete } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { AppointmentStatus } from './entities/appointment.entity';
import { CreateBreakTimeDto } from './dto/create-break-time.dto';
import { GetAppointmentsHistoryDto } from './dto/get-appointments-history.dto';
import { UpdateTransportStatusDto } from './dto/update-transport-status.dto';
import { ConfirmPickupDto } from './dto/confirm-pickup.dto';
import { ConfirmDeliveryDto } from './dto/confirm-delivery.dto';
import { ConfirmationCodesService } from './confirmation-codes.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffAuthGuard } from '../auth/guards/staff-auth.guard';
import { BusinessOrStaffAuthGuard } from '../auth/guards/business-or-staff-auth.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { StaffPermission } from '../staff/entities/staff.entity';

@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly confirmationCodesService: ConfirmationCodesService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async findByBusiness(
    @Request() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const businessId = req.user.sub;
    
    // Use the same timezone-safe date parsing as in client-appointments
    let start: Date | undefined;
    let end: Date | undefined;
    
    if (startDate) {
      const [year, month, day] = startDate.split('-').map(Number);
      start = new Date(year, month - 1, day); // month is 0-indexed
    }
    
    if (endDate) {
      const [year, month, day] = endDate.split('-').map(Number);
      end = new Date(year, month - 1, day); // month is 0-indexed
    }
    
    return this.appointmentsService.findByBusiness(businessId, start, end);
  }

  @Get('transport')
  @UseGuards(BusinessOrStaffAuthGuard)
  @RequirePermissions(StaffPermission.TRANSPORT_ACCESS)
  async getTransportAppointments(@Request() req) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : req.user.businessId;
    return this.confirmationCodesService.getTransportAppointments(businessId);
  }

  @Get('today')
  @UseGuards(JwtAuthGuard)
  async getTodayAppointments(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getTodayAppointments(businessId);
  }

  @Get('day/:date')
  @UseGuards(JwtAuthGuard)
  async getDayAppointments(
    @Request() req,
    @Param('date') date: string,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getDayAppointments(businessId, date);
  }

  @Get('week/:date')
  @UseGuards(JwtAuthGuard)
  async getWeekAppointments(
    @Request() req,
    @Param('date') date: string,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getWeekAppointments(businessId, date);
  }

  @Get('month/:year/:month')
  @UseGuards(JwtAuthGuard)
  async getMonthAppointments(
    @Request() req,
    @Param('year') year: string,
    @Param('month') month: string,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getMonthAppointments(businessId, parseInt(year), parseInt(month));
  }

  @Get('upcoming')
  @UseGuards(JwtAuthGuard)
  async getUpcomingAppointments(
    @Request() req,
    @Query('limit') limit?: string,
  ) {
    const businessId = req.user.sub;
    const limitNumber = limit ? parseInt(limit, 10) : 10;
    return this.appointmentsService.getUpcomingAppointments(businessId, limitNumber);
  }

  @Get('dashboard-stats')
  @UseGuards(JwtAuthGuard)
  async getDashboardStats(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getDashboardStats(businessId);
  }

  @Get('monthly-averages')
  @UseGuards(JwtAuthGuard)
  async getMonthlyAverages(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getMonthlyAverages(businessId);
  }

  @Get('financial-overview')
  @UseGuards(JwtAuthGuard)
  async getFinancialOverview(
    @Request() req,
    @Query('period') period?: 'week' | 'month' | 'quarter' | 'year'
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getFinancialOverview(businessId, period);
  }

  @Get('monthly-earnings-trend')
  @UseGuards(JwtAuthGuard)
  async getMonthlyEarningsTrend(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getMonthlyEarningsTrend(businessId);
  }

  @Get('service-earnings')
  @UseGuards(JwtAuthGuard)
  async getServiceEarnings(
    @Request() req,
    @Query('period') period?: 'week' | 'month' | 'quarter' | 'year'
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getServiceEarnings(businessId, period);
  }

  @Get('category-earnings')
  @UseGuards(JwtAuthGuard)
  async getCategoryEarnings(
    @Request() req,
    @Query('period') period?: 'week' | 'month' | 'quarter' | 'year'
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getCategoryEarnings(businessId, period);
  }

  @Get('payout-history')
  @UseGuards(JwtAuthGuard)
  async getPayoutHistory(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getPayoutHistory(businessId);
  }

  @Get('pending-payout')
  @UseGuards(JwtAuthGuard)
  async getPendingPayout(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.getPendingPayout(businessId);
  }

  @Post('create-payout')
  @UseGuards(JwtAuthGuard)
  async createWeeklyPayout(@Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.createWeeklyPayout(businessId);
  }

  @Get('history')
  @UseGuards(JwtAuthGuard)
  async getAppointmentsHistory(
    @Request() req,
    @Query() query: GetAppointmentsHistoryDto,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.getAppointmentsHistory(
      businessId,
      query.page,
      query.limit,
      query.search,
      query.status,
      query.paymentStatus,
      query.startDate,
      query.endDate
    );
  }

  @Get('pending-review')
  @UseGuards(JwtAuthGuard)
  async getPendingReviewAppointment(@Request() req: any) {
    const userId = req.user.sub;
    return this.appointmentsService.getMostRecentCompletedAppointmentForReview(userId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('id') id: string, @Request() req) {
    const businessId = req.user.sub;
    return this.appointmentsService.findOne(id, businessId);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: AppointmentStatus,
    @Request() req,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.updateStatus(id, businessId, status);
  }

  @Post('break-time')
  @UseGuards(JwtAuthGuard)
  async createBreakTime(
    @Body() createBreakTimeDto: CreateBreakTimeDto,
    @Request() req,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.createBreakTime(businessId, createBreakTimeDto);
  }

  @Delete('break-time/:id')
  @UseGuards(JwtAuthGuard)
  async deleteBreakTime(
    @Param('id') id: string,
    @Request() req,
  ) {
    const businessId = req.user.sub;
    return this.appointmentsService.deleteBreakTime(id, businessId);
  }

  @Patch(':id/transport-status')
  @UseGuards(BusinessOrStaffAuthGuard)
  @RequirePermissions(StaffPermission.TRANSPORT_ACCESS)
  async updateTransportStatus(
    @Param('id') id: string,
    @Body() updateTransportStatusDto: UpdateTransportStatusDto,
    @Request() req,
  ) {
    await this.confirmationCodesService.updateTransportStatus(id, updateTransportStatusDto.status);
    return { message: 'Status atualizado com sucesso' };
  }

  @Post(':id/confirm-pickup')
  @UseGuards(BusinessOrStaffAuthGuard)
  @RequirePermissions(StaffPermission.TRANSPORT_ACCESS)
  async confirmPickup(
    @Param('id') id: string,
    @Body() confirmPickupDto: ConfirmPickupDto,
    @Request() req,
  ) {
    return this.confirmationCodesService.confirmPickup(id, confirmPickupDto.code, confirmPickupDto.driverNotes);
  }

  @Post(':id/confirm-delivery')
  @UseGuards(BusinessOrStaffAuthGuard)
  @RequirePermissions(StaffPermission.TRANSPORT_ACCESS)
  async confirmDelivery(
    @Param('id') id: string,
    @Body() confirmDeliveryDto: ConfirmDeliveryDto,
    @Request() req,
  ) {
    return this.confirmationCodesService.confirmDelivery(id, confirmDeliveryDto.code, confirmDeliveryDto.driverNotes);
  }

  @Get('status/in-service')
  @UseGuards(BusinessOrStaffAuthGuard)
  async getInServiceAppointments(@Request() req) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : req.user.businessId;
    return this.confirmationCodesService.getInServiceAppointments(businessId);
  }

  @Patch(':id/ready-for-delivery')
  @UseGuards(BusinessOrStaffAuthGuard)
  async markReadyForDelivery(
    @Param('id') id: string,
    @Request() req,
  ) {
    // Business owners use req.user.sub, staff use req.user.businessId
    const businessId = req.user.userType === 'business' ? req.user.sub : req.user.businessId;
    await this.confirmationCodesService.markReadyForDelivery(id, businessId);
    return { message: 'Pet marcado como pronto para entrega' };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.appointmentsService.remove(id);
  }

  @Post(':id/mark-review-requested')
  @UseGuards(JwtAuthGuard)
  async markReviewRequested(@Param('id') id: string, @Request() req: any) {
    const userId = req.user.sub;
    await this.appointmentsService.markReviewRequested(id, userId);
    return { message: 'Review request marked successfully' };
  }
} 