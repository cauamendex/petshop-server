import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DeviceToken, NotificationLog, NotificationSchedule, NotificationType, NotificationStatus, NotificationSettings } from './notifications.entity';
import { User } from '../users/entities/user.entity';
import { Appointment, AppointmentStatus } from '../appointments/entities/appointment.entity';

interface ExpoMessage {
  to: string;
  sound: 'default';
  title: string;
  body: string;
  data?: Record<string, any>;
}

interface ExpoReceipt {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: any;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(DeviceToken)
    private deviceTokenRepository: Repository<DeviceToken>,
    @InjectRepository(NotificationLog)
    private notificationLogRepository: Repository<NotificationLog>,
    @InjectRepository(NotificationSchedule)
    private notificationScheduleRepository: Repository<NotificationSchedule>,
    @InjectRepository(NotificationSettings)
    private notificationSettingsRepository: Repository<NotificationSettings>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Appointment)
    private appointmentRepository: Repository<Appointment>,
  ) {}

  /**
   * Registra token de dispositivo
   */
  async registerDeviceToken(userId: string, pushToken: string, platform: string): Promise<void> {
    try {
      // Verificar se já existe um token para este usuário e plataforma
      let deviceToken = await this.deviceTokenRepository.findOne({
        where: { userId, platform, isActive: true }
      });

      if (deviceToken) {
        // Atualizar token existente
        deviceToken.pushToken = pushToken;
        deviceToken.updatedAt = new Date();
      } else {
        // Criar novo token
        deviceToken = this.deviceTokenRepository.create({
          userId,
          pushToken,
          platform,
          isActive: true,
        });
      }

      await this.deviceTokenRepository.save(deviceToken);
      this.logger.log(`Device token registered for user ${userId} on ${platform}`);
    } catch (error) {
      this.logger.error(`Error registering device token: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Remove token de dispositivo
   */
  async unregisterDeviceToken(pushToken: string): Promise<void> {
    try {
      await this.deviceTokenRepository.update(
        { pushToken },
        { isActive: false }
      );
      this.logger.log(`Device token unregistered: ${pushToken}`);
    } catch (error) {
      this.logger.error(`Error unregistering device token: ${error.message}`, error.stack);
    }
  }

  /**
   * Envia notificação para um usuário específico
   */
  async sendNotificationToUser(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    data?: Record<string, any>,
    appointmentId?: string
  ): Promise<void> {
    try {
      // Buscar tokens ativos do usuário
      const deviceTokens = await this.deviceTokenRepository.find({
        where: { userId, isActive: true }
      });

      if (deviceTokens.length === 0) {
        this.logger.warn(`No active device tokens found for user ${userId}`);
        return;
      }

      // Criar log de notificação
      const notificationLog = this.notificationLogRepository.create({
        userId,
        type,
        title,
        body,
        data,
        appointmentId,
        status: NotificationStatus.PENDING,
      });

      const savedLog = await this.notificationLogRepository.save(notificationLog);

      // Enviar para todos os dispositivos do usuário
      const messages: ExpoMessage[] = deviceTokens.map(token => ({
        to: token.pushToken,
        sound: 'default',
        title,
        body,
        data: {
          ...data,
          type,
          appointmentId,
          notificationId: savedLog.id,
        },
      }));

      await this.sendPushNotifications(messages, savedLog.id);

    } catch (error) {
      this.logger.error(`Error sending notification to user ${userId}: ${error.message}`, error.stack);
    }
  }

  /**
   * Envia notificações push usando Expo Push API
   */
  private async sendPushNotifications(messages: ExpoMessage[], logId: string): Promise<void> {
    try {
      const chunks = this.chunkArray(messages, 100); // Expo limita a 100 por request

      for (const chunk of chunks) {
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(chunk),
        });

        if (!response.ok) {
          throw new Error(`Expo push failed: ${response.statusText}`);
        }

        const receipts = await response.json() as ExpoReceipt[];
        
        // Atualizar status do log
        await this.updateNotificationStatus(logId, receipts);
      }

    } catch (error) {
      this.logger.error(`Error sending push notifications: ${error.message}`, error.stack);
      
      // Marcar como falha
      await this.notificationLogRepository.update(
        { id: logId },
        { 
          status: NotificationStatus.FAILED,
          errorMessage: error.message 
        }
      );
    }
  }

  /**
   * Atualiza status da notificação baseado nos receipts do Expo
   */
  private async updateNotificationStatus(logId: string, receipts: ExpoReceipt[]): Promise<void> {
    const hasError = receipts.some(receipt => receipt.status === 'error');
    const hasSuccess = receipts.some(receipt => receipt.status === 'ok');

    let status = NotificationStatus.SENT;
    let errorMessage: string | undefined = undefined;

    if (hasError && !hasSuccess) {
      status = NotificationStatus.FAILED;
      const errorReceipt = receipts.find(r => r.status === 'error');
      errorMessage = errorReceipt?.message || 'Unknown error';
    } else if (hasError && hasSuccess) {
      status = NotificationStatus.SENT; // Partially successful
    }

    await this.notificationLogRepository.update(
      { id: logId },
      { 
        status,
        errorMessage,
        expoReceiptId: receipts[0]?.id 
      }
    );
  }

  /**
   * Agenda notificação para envio futuro
   */
  async scheduleNotification(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    scheduledFor: Date,
    data?: Record<string, any>,
    appointmentId?: string
  ): Promise<NotificationSchedule> {
    const schedule = this.notificationScheduleRepository.create({
      userId,
      type,
      title,
      body,
      data,
      scheduledFor,
      appointmentId,
      isSent: false,
    });

    return this.notificationScheduleRepository.save(schedule);
  }

  /**
   * Agenda lembretes para um agendamento
   */
  async scheduleAppointmentReminders(appointment: Appointment): Promise<void> {
    try {
      const appointmentDateTime = new Date(`${appointment.appointmentDate}T${appointment.appointmentTime}`);
      
      const reminders = [
        {
          minutes: 1440, // 24 horas antes
          title: '📅 Lembrete: Agendamento amanhã',
          body: `Seu pet ${appointment.pet.name} tem agendamento amanhã na ${appointment.business.name}.`
        },
        {
          minutes: 60, // 1 hora antes
          title: '🐾 Lembrete: Agendamento em 1 hora',
          body: `O agendamento do ${appointment.pet.name} na ${appointment.business.name} é em 1 hora!`
        },
        {
          minutes: 15, // 15 minutos antes
          title: '⏰ Agendamento em 15 minutos',
          body: `Não se esqueça! O agendamento do ${appointment.pet.name} é em 15 minutos.`
        }
      ];

      for (const reminder of reminders) {
        const reminderTime = new Date(appointmentDateTime.getTime() - reminder.minutes * 60 * 1000);
        
        // Só agendar se for no futuro
        if (reminderTime > new Date()) {
          await this.scheduleNotification(
            appointment.client.id,
            NotificationType.REMINDER,
            reminder.title,
            reminder.body,
            reminderTime,
            {
              appointmentId: appointment.id,
              reminderType: `${reminder.minutes}min_before`
            },
            appointment.id
          );
        }
      }

      this.logger.log(`Reminders scheduled for appointment ${appointment.id}`);
    } catch (error) {
      this.logger.error(`Error scheduling appointment reminders: ${error.message}`, error.stack);
    }
  }

  /**
   * Envia notificação de mudança de status do agendamento
   */
  async sendAppointmentStatusUpdate(appointmentId: string, newStatus: AppointmentStatus): Promise<void> {
    try {
      const appointment = await this.appointmentRepository.findOne({
        where: { id: appointmentId },
        relations: ['client', 'pet', 'business']
      });

      if (!appointment) {
        this.logger.warn(`Appointment ${appointmentId} not found for status update notification`);
        return;
      }

      const statusMessages = {
        [AppointmentStatus.CONFIRMED]: {
          title: '✅ Agendamento Confirmado',
          body: `Seu agendamento para ${appointment.pet.name} foi confirmado na ${appointment.business.name}.`
        },
        [AppointmentStatus.DRIVER_ASSIGNED]: {
          title: '🚗 Motorista Designado',
          body: `Um motorista foi designado para buscar ${appointment.pet.name}. Aguarde mais informações.`
        },
        [AppointmentStatus.PICKUP_IN_PROGRESS]: {
          title: '🚕 Motorista a caminho',
          body: `O motorista está a caminho para buscar ${appointment.pet.name}. Prepare-se!`
        },
        [AppointmentStatus.PET_COLLECTED]: {
          title: '✅ Pet coletado',
          body: `${appointment.pet.name} foi coletado com sucesso e está a caminho do estabelecimento.`
        },
        [AppointmentStatus.IN_SERVICE]: {
          title: '🏥 Em atendimento',
          body: `${appointment.pet.name} chegou na ${appointment.business.name} e está sendo atendido.`
        },
        [AppointmentStatus.DELIVERY_IN_PROGRESS]: {
          title: '🚗 Retorno iniciado',
          body: `O atendimento foi concluído. ${appointment.pet.name} está voltando para casa.`
        },
        [AppointmentStatus.COMPLETED]: {
          title: '🎉 Agendamento concluído',
          body: `${appointment.pet.name} foi entregue com sucesso! Obrigado por usar nossos serviços.`
        },
        [AppointmentStatus.CANCELLED]: {
          title: '❌ Agendamento cancelado',
          body: `Seu agendamento para ${appointment.pet.name} foi cancelado.`
        }
      };

      const message = statusMessages[newStatus];
      if (message) {
        await this.sendNotificationToUser(
          appointment.client.id,
          NotificationType.STATUS_UPDATE,
          message.title,
          message.body,
          {
            appointmentId: appointment.id,
            status: newStatus,
            petName: appointment.pet.name,
            businessName: appointment.business.name
          },
          appointment.id
        );
      }

    } catch (error) {
      this.logger.error(`Error sending status update notification: ${error.message}`, error.stack);
    }
  }

  /**
   * Processa notificações agendadas (executa a cada minuto)
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async processScheduledNotifications(): Promise<void> {
    try {
      const now = new Date();
      const pendingNotifications = await this.notificationScheduleRepository.find({
        where: {
          isSent: false,
          scheduledFor: LessThan(now)
        },
        take: 50 // Processar até 50 por vez
      });

      this.logger.log(`Processing ${pendingNotifications.length} scheduled notifications`);

      for (const notification of pendingNotifications) {
        await this.sendNotificationToUser(
          notification.userId,
          notification.type,
          notification.title,
          notification.body,
          notification.data,
          notification.appointmentId
        );

        // Marcar como enviada
        notification.isSent = true;
        await this.notificationScheduleRepository.save(notification);
      }

    } catch (error) {
      this.logger.error(`Error processing scheduled notifications: ${error.message}`, error.stack);
    }
  }

  /**
   * Envia notificação promocional para todos os usuários ativos
   */
  async sendPromotionalNotification(
    title: string,
    body: string,
    data?: Record<string, any>
  ): Promise<void> {
    try {
      // Buscar todos os usuários com tokens ativos
      const deviceTokens = await this.deviceTokenRepository.find({
        where: { isActive: true },
        relations: ['user']
      });

      const uniqueUsers = new Map<string, string>();
      deviceTokens.forEach(token => {
        if (!uniqueUsers.has(token.userId)) {
          uniqueUsers.set(token.userId, token.userId);
        }
      });

      this.logger.log(`Sending promotional notification to ${uniqueUsers.size} users`);

      // Enviar para cada usuário
      for (const userId of uniqueUsers.keys()) {
        await this.sendNotificationToUser(
          userId,
          NotificationType.PROMOTION,
          title,
          body,
          data
        );
      }

    } catch (error) {
      this.logger.error(`Error sending promotional notification: ${error.message}`, error.stack);
    }
  }

  /**
   * Limpa notificações antigas (executa diariamente)
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldNotifications(): Promise<void> {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // Limpar logs de notificação antigos
      const deletedLogs = await this.notificationLogRepository.delete({
        createdAt: LessThan(thirtyDaysAgo)
      });

      // Limpar agendamentos antigos já enviados
      const deletedSchedules = await this.notificationScheduleRepository.delete({
        isSent: true,
        createdAt: LessThan(thirtyDaysAgo)
      });

      this.logger.log(`Cleanup completed: ${deletedLogs.affected} logs, ${deletedSchedules.affected} schedules deleted`);

    } catch (error) {
      this.logger.error(`Error during cleanup: ${error.message}`, error.stack);
    }
  }

  /**
   * Função auxiliar para dividir array em chunks
   */
  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Obtém estatísticas de notificações
   */
  async getNotificationStats(userId?: string): Promise<any> {
    const baseWhere = userId ? { userId } : {};

    const [totalSent, totalFailed, totalPending] = await Promise.all([
      this.notificationLogRepository.count({ 
        where: { ...baseWhere, status: NotificationStatus.SENT } 
      }),
      this.notificationLogRepository.count({ 
        where: { ...baseWhere, status: NotificationStatus.FAILED } 
      }),
      this.notificationScheduleRepository.count({ 
        where: { ...baseWhere, isSent: false } 
      })
    ]);

    return {
      totalSent,
      totalFailed,
      totalPending,
      successRate: totalSent + totalFailed > 0 ? (totalSent / (totalSent + totalFailed) * 100).toFixed(2) : 0
    };
  }

  /**
   * Atualiza configurações de notificação do usuário
   */
  async updateNotificationSettings(userId: string, settings: Partial<NotificationSettings>): Promise<void> {
    try {
      // Buscar configurações existentes
      let userSettings = await this.notificationSettingsRepository.findOne({
        where: { userId }
      });

      if (userSettings) {
        // Atualizar configurações existentes
        await this.notificationSettingsRepository.update(
          { userId },
          settings
        );
      } else {
        // Criar novas configurações
        userSettings = this.notificationSettingsRepository.create({
          userId,
          ...settings
        });
        await this.notificationSettingsRepository.save(userSettings);
      }

      this.logger.log(`Notification settings updated for user ${userId}`);
    } catch (error) {
      this.logger.error(`Error updating notification settings: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Obtém configurações de notificação do usuário
   */
  async getNotificationSettings(userId: string): Promise<NotificationSettings> {
    try {
      let settings = await this.notificationSettingsRepository.findOne({
        where: { userId }
      });

      if (!settings) {
        // Criar configurações padrão se não existirem
        settings = this.notificationSettingsRepository.create({
          userId,
          emailNotifications: true,
          pushNotifications: false,
          smsNotifications: false,
          marketingEmails: true,
          appointmentReminders: true,
          statusUpdates: true,
          promotionalOffers: false
        });
        await this.notificationSettingsRepository.save(settings);
      }

      return settings;
    } catch (error) {
      this.logger.error(`Error getting notification settings: ${error.message}`, error.stack);
      throw error;
    }
  }
} 