import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class UpdateUserDocumentDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{11}$/, { message: 'Document deve conter exatamente 11 dígitos' })
  document: string;
} 