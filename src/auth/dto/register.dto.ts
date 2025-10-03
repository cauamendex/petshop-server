import { IsEmail, IsString, MinLength, IsNotEmpty, IsOptional, Matches } from 'class-validator';

export class RegisterDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  name: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{11}$/, { message: 'Document deve conter exatamente 11 dígitos' })
  document?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
} 