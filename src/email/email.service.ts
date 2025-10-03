import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as brevo from '@getbrevo/brevo';
import { EmailData } from './interfaces/email-template.interface';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiInstance: brevo.TransactionalEmailsApi;
  private readonly defaultSender = {
    email: 'noreply@example.com',
    name: 'Kiba'
  };

  constructor(private configService: ConfigService) {
    this.apiInstance = new brevo.TransactionalEmailsApi();
    
    // Configurar API key do Brevo
    const apiKey = this.configService.get<string>('BREVO_API_KEY');
    if (!apiKey) {
      throw new Error('BREVO_API_KEY não encontrada nas variáveis de ambiente');
    }

    this.apiInstance.setApiKey(brevo.TransactionalEmailsApiApiKeys.apiKey, apiKey);
    this.logger.log('Serviço de email inicializado com Brevo');
  }

  /**
   * Método único para envio de emails
   * Todos os tipos de email devem usar este método
   */
  async sendEmail(emailData: EmailData): Promise<void> {
    try {
      const sendSmtpEmail = new brevo.SendSmtpEmail();
      sendSmtpEmail.to = [{ email: emailData.to, name: emailData.toName }];
      sendSmtpEmail.subject = emailData.template.subject;
      sendSmtpEmail.sender = this.defaultSender;
      sendSmtpEmail.htmlContent = emailData.template.htmlContent;

      const result = await this.apiInstance.sendTransacEmail(sendSmtpEmail);
      
      this.logger.log(`Email enviado para ${emailData.to} - MessageID: ${result.body?.messageId || 'N/A'}`);
    } catch (error) {
      this.logger.error(`Erro ao enviar email para ${emailData.to}:`, error.message || error);
      throw new Error('Falha ao enviar email');
    }
  }
} 