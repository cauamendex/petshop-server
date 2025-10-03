import { EmailTemplate, PasswordResetTemplateData } from '../interfaces/email-template.interface';
import { getBaseEmailTemplate } from './base.template';

export const getPasswordResetTemplate = (data: PasswordResetTemplateData): EmailTemplate => {
  const { resetUrl, userName } = data;
  
  const content = `
    <h2>Recuperação de senha</h2>
    
    <p>Olá${userName ? `, ${userName}` : ''}!</p>
    
    <p>Recebemos uma solicitação para redefinir a senha da sua conta Kiba.</p>
    
    <div style="text-align: center;">
      <a href="${resetUrl}" class="button">Redefinir senha</a>
    </div>
    
    <p>Se o botão não funcionar, copie e cole este link no seu navegador:</p>
    <p style="word-break: break-all; color: #666;">${resetUrl}</p>
    
    <div style="margin-top: 20px; padding: 15px; background-color: #fff3cd; border-left: 4px solid #ffc107; border-radius: 4px;">
      <p><strong>⚠️ Importante:</strong></p>
      <ul style="margin: 5px 0;">
        <li>Este link expira em <strong>1 hora</strong></li>
        <li>Se você não solicitou esta alteração, ignore este email</li>
        <li>Nunca compartilhe este link com outras pessoas</li>
      </ul>
    </div>
  `;

  return {
    subject: 'Kiba - Recuperação de senha',
    htmlContent: getBaseEmailTemplate(content)
  };
}; 