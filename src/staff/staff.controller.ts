import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { StaffService } from './staff.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateStaffInviteDto } from './dto/create-staff-invite.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';

@Controller('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async getStaff(@Request() req) {
    const businessId = req.user.sub;
    return this.staffService.getStaff(businessId);
  }

  @Get('invites')
  @UseGuards(JwtAuthGuard)
  async getStaffInvites(@Request() req) {
    const businessId = req.user.sub;
    return this.staffService.getStaffInvites(businessId);
  }

  @Post('invites')
  @UseGuards(JwtAuthGuard)
  async createStaffInvite(@Request() req, @Body() createStaffInviteDto: CreateStaffInviteDto) {
    const businessId = req.user.sub;
    const invitedBy = req.user.sub;
    return this.staffService.createStaffInvite(businessId, invitedBy, createStaffInviteDto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  async updateStaff(@Request() req, @Param('id') id: string, @Body() updateStaffDto: UpdateStaffDto) {
    const businessId = req.user.sub;
    return this.staffService.updateStaff(id, businessId, updateStaffDto);
  }

  @Delete('invites/:id')
  @UseGuards(JwtAuthGuard)
  async cancelStaffInvite(@Request() req, @Param('id') id: string) {
    const businessId = req.user.sub;
    await this.staffService.cancelStaffInvite(id, businessId);
    return { message: 'Convite cancelado com sucesso' };
  }

  @Post('invites/:id/resend')
  @UseGuards(JwtAuthGuard)
  async resendStaffInvite(@Request() req, @Param('id') id: string) {
    const businessId = req.user.sub;
    return this.staffService.resendStaffInvite(id, businessId);
  }

  @Get('invites/details/:token')
  async getInviteDetails(@Param('token') token: string) {
    return this.staffService.getInviteDetails(token);
  }

  @Post('invites/accept')
  async acceptStaffInvite(@Body() acceptInviteDto: AcceptInviteDto) {
    return this.staffService.acceptStaffInvite(acceptInviteDto);
  }
} 