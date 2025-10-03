import { Controller, Post, Body, Request, UseGuards, Get, Query } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotificationType } from './notifications.entity';

interface RegisterTokenDto {
  pushToken: string;
  platform: string;
}

interface UnregisterTokenDto {
  pushToken: string;
}

interface ScheduleNotificationDto {
  type: NotificationType;
  title: string;
  body: string;
  scheduledFor: string; // ISO date string
  data?: Record<string, any>;
  appointmentId?: string;
}

interface PromotionalNotificationDto {
  title: string;
  body: string;
  data?: Record<string, any>;
}

interface NotificationSettingsDto {
  emailNotifications?: boolean;
  pushNotifications?: boolean;
  smsNotifications?: boolean;
  marketingEmails?: boolean;
  appointmentReminders?: boolean;
  statusUpdates?: boolean;
  promotionalOffers?: boolean;
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * Registra token de dispositivo para o usuário autenticado
   */
  @Post('register-token')
  @UseGuards(JwtAuthGuard)
  async registerToken(@Request() req, @Body() registerTokenDto: RegisterTokenDto) {
    const userId = req.user.sub;
    await this.notificationsService.registerDeviceToken(
      userId,
      registerTokenDto.pushToken,
      registerTokenDto.platform
    );
    
    return {
      success: true,
      message: 'Device token registered successfully'
    };
  }

  /**
   * Remove token de dispositivo
   */
  @Post('unregister-token')
  @UseGuards(JwtAuthGuard)
  async unregisterToken(@Body() unregisterTokenDto: UnregisterTokenDto) {
    await this.notificationsService.unregisterDeviceToken(unregisterTokenDto.pushToken);
    
    return {
      success: true,
      message: 'Device token unregistered successfully'
    };
  }

  /**
   * Atualiza configurações de notificação do usuário
   */
  @Post('settings')
  @UseGuards(JwtAuthGuard)
  async updateNotificationSettings(@Request() req, @Body() settingsDto: NotificationSettingsDto) {
    const userId = req.user.sub;
    await this.notificationsService.updateNotificationSettings(userId, settingsDto);
    
    return {
      success: true,
      message: 'Notification settings updated successfully'
    };
  }

  /**
   * Obtém configurações de notificação do usuário
   */
  @Get('settings')
  @UseGuards(JwtAuthGuard)
  async getNotificationSettings(@Request() req) {
    const userId = req.user.sub;
    const settings = await this.notificationsService.getNotificationSettings(userId);
    
    return {
      success: true,
      data: settings
    };
  }

  /**
   * Agenda uma notificação para o usuário autenticado
   */
  @Post('schedule')
  @UseGuards(JwtAuthGuard)
  async scheduleNotification(@Request() req, @Body() scheduleDto: ScheduleNotificationDto) {
    const userId = req.user.sub;
    const scheduledFor = new Date(scheduleDto.scheduledFor);
    
    const schedule = await this.notificationsService.scheduleNotification(
      userId,
      scheduleDto.type,
      scheduleDto.title,
      scheduleDto.body,
      scheduledFor,
      scheduleDto.data,
      scheduleDto.appointmentId
    );
    
    return {
      success: true,
      data: {
        id: schedule.id,
        scheduledFor: schedule.scheduledFor
      }
    };
  }

  /**
   * Envia notificação promocional para todos os usuários (admin only)
   * Em produção, você adicionaria verificação de admin/business owner
   */
  @Post('promotional')
  @UseGuards(JwtAuthGuard)
  async sendPromotionalNotification(@Body() promotionalDto: PromotionalNotificationDto) {
    await this.notificationsService.sendPromotionalNotification(
      promotionalDto.title,
      promotionalDto.body,
      promotionalDto.data
    );
    
    return {
      success: true,
      message: 'Promotional notification sent successfully'
    };
  }

  /**
   * Obtém estatísticas de notificações
   */
  @Get('stats')
  @UseGuards(JwtAuthGuard)
  async getNotificationStats(@Request() req, @Query('global') global?: string) {
    const userId = global === 'true' ? undefined : req.user.sub;
    const stats = await this.notificationsService.getNotificationStats(userId);
    
    return {
      success: true,
      data: stats
    };
  }
} 