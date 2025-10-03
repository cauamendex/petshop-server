import { IsEmail, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Email deve ter um formato válido' })
  @IsNotEmpty({ message: 'Email é obrigatório' })
  email: string;

  @IsOptional()
  @IsEnum(['user', 'business'], { message: 'Tipo de usuário deve ser "user" ou "business"' })
  userType?: 'user' | 'business';
} 