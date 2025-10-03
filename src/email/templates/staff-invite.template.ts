import { EmailTemplate, StaffInviteTemplateData } from '../interfaces/email-template.interface';
import { getBaseEmailTemplate } from './base.template';

export const getStaffInviteTemplate = (data: StaffInviteTemplateData): EmailTemplate => {
  const { inviteUrl, staffName, businessName, role } = data;
  
  const roleTranslations: { [key: string]: string } = {
    'driver': 'Motorista',
    'groomer': 'Tosador(a)',
    'veterinarian': 'Veterinário(a)',
    'receptionist': 'Recepcionista',
    'manager': 'Gerente'
  };

  const translatedRole = roleTranslations[role] || role;
  
  const content = `
    <h2>✉️ Você foi convidado!</h2>
    
    <p>Olá, ${staffName}!</p>
    
    <p>Você recebeu um convite para trabalhar como <strong>${translatedRole}</strong> no <strong>${businessName}</strong> através da plataforma Kiba.</p>
    
    <div class="highlight">
      <h3>🎉 Bem-vindo à equipe!</h3>
      <p><strong>Estabelecimento:</strong> ${businessName}</p>
      <p><strong>Função:</strong> ${translatedRole}</p>
      <p><strong>Plataforma:</strong> Kiba - Gestão de serviços pet</p>
    </div>
    
    <p>Para aceitar o convite e configurar sua conta, clique no botão abaixo:</p>
    
    <div style="text-align: center;">
      <a href="${inviteUrl}" class="button">Aceitar Convite</a>
    </div>
    
    <p>Se o botão não funcionar, copie e cole este link no seu navegador:</p>
    <p style="word-break: break-all; color: #666;">${inviteUrl}</p>
    
    <div style="margin-top: 20px; padding: 15px; background-color: #e8f4fd; border-left: 4px solid #0dcaf0; border-radius: 4px;">
      <p><strong>⚠️ Importante:</strong></p>
      <ul style="margin: 5px 0;">
        <li>Este convite expira em <strong>7 dias</strong></li>
        <li>Você precisará criar uma senha durante o processo</li>
        <li>Se você não esperava este convite, pode ignorar este email</li>
      </ul>
      <p style="margin-top: 10px; font-weight: bold;">Bem-vindo à plataforma Kiba!</p>
    </div>
  `;

  return {
    subject: `Convite para trabalhar no ${businessName} - Kiba`,
    htmlContent: getBaseEmailTemplate(content)
  };
}; 