import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request } from '@nestjs/common';
import { AdminNoticesService } from './admin-notices.service';
import { CreateAdminNoticeDto } from './dto/create-admin-notice.dto';
import { UpdateAdminNoticeDto } from './dto/update-admin-notice.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessOrStaffAuthGuard } from '../auth/guards/business-or-staff-auth.guard';

@Controller('admin/notices')
@UseGuards(JwtAuthGuard)
export class AdminNoticesController {
  constructor(private readonly adminNoticesService: AdminNoticesService) {}

  @Post()
  create(@Body() createAdminNoticeDto: CreateAdminNoticeDto) {
    return this.adminNoticesService.create(createAdminNoticeDto);
  }

  @Get()
  findAll() {
    return this.adminNoticesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminNoticesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAdminNoticeDto: UpdateAdminNoticeDto) {
    return this.adminNoticesService.update(id, updateAdminNoticeDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.adminNoticesService.remove(id);
    return { success: true, message: 'Notificação excluída com sucesso' };
  }

  @Post(':id/send')
  async sendNotice(@Param('id') id: string) {
    const notice = await this.adminNoticesService.sendNotice(id);
    return { success: true, message: 'Notificação enviada com sucesso', data: notice };
  }
}

@Controller('business/notices')
@UseGuards(BusinessOrStaffAuthGuard)
export class BusinessNoticesController {
  constructor(private readonly adminNoticesService: AdminNoticesService) {}

  @Get()
  getMyNotices(@Request() req) {
    const businessId = req.user.businessId || req.user.sub;
    return this.adminNoticesService.getBusinessNotices(businessId);
  }

  @Get('unread-count')
  async getUnreadCount(@Request() req) {
    const businessId = req.user.businessId || req.user.sub;
    const count = await this.adminNoticesService.getUnreadCount(businessId);
    return { count };
  }

  @Post(':noticeId/mark-read')
  async markAsRead(@Request() req, @Param('noticeId') noticeId: string) {
    const businessId = req.user.businessId || req.user.sub;
    await this.adminNoticesService.markAsRead(businessId, noticeId);
    return { success: true, message: 'Notificação marcada como lida' };
  }
}

@Controller('client/notices')
@UseGuards(JwtAuthGuard)
export class ClientNoticesController {
  constructor(private readonly adminNoticesService: AdminNoticesService) {}

  @Get()
  async getMyNotices(@Request() req) {
    // Verificar se é usuário normal (não business/staff)
    if (req.user.userType !== 'user') {
      throw new Error('Acesso restrito a clientes');
    }
    
    const clientId = req.user.sub;
    const notifications = await this.adminNoticesService.getClientNotices(clientId);
    const unreadCount = await this.adminNoticesService.getClientUnreadCount(clientId);
    
    return {
      notifications,
      unreadCount
    };
  }

  @Get('unread-count')
  async getUnreadCount(@Request() req) {
    if (req.user.userType !== 'user') {
      throw new Error('Acesso restrito a clientes');
    }
    
    const clientId = req.user.sub;
    const count = await this.adminNoticesService.getClientUnreadCount(clientId);
    return { count };
  }

  @Patch(':clientNoticeId/read')
  async markAsRead(@Request() req, @Param('clientNoticeId') clientNoticeId: string) {
    if (req.user.userType !== 'user') {
      throw new Error('Acesso restrito a clientes');
    }
    
    const clientId = req.user.sub;
    await this.adminNoticesService.markClientNoticeAsRead(clientId, clientNoticeId);
    return { success: true, message: 'Notificação marcada como lida' };
  }
} 