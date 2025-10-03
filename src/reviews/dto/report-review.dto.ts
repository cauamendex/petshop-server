import { IsNotEmpty, IsEnum } from 'class-validator';

export enum ReportReason {
  OFFENSIVE_CONTENT = 'Conteúdo ofensivo ou difamatório',
  SPAM = 'Spam ou concorrência desleal',
  FAKE_REVIEW = 'Avaliação falsa',
  INAPPROPRIATE_LANGUAGE = 'Linguagem inadequada',
  PERSONAL_ATTACK = 'Ataque pessoal',
  MISINFORMATION = 'Informações falsas',
  OTHER = 'Outro motivo'
}

export class ReportReviewDto {
  @IsEnum(ReportReason)
  @IsNotEmpty()
  reason: ReportReason;
} 