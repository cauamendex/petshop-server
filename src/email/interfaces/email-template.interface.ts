export interface EmailTemplate {
  subject: string;
  htmlContent: string;
}

export interface EmailData {
  to: string;
  toName?: string;
  template: EmailTemplate;
}

export interface PasswordResetTemplateData {
  resetUrl: string;
  userName?: string;
}

export interface StaffInviteTemplateData {
  inviteUrl: string;
  staffName: string;
  businessName: string;
  role: string;
} 