import { IsString, IsEnum, IsNotEmpty, MinLength, MaxLength } from 'class-validator';
import { AdminNoticeAudience } from '../entities/admin-notice.entity';

export class CreateAdminNoticeDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(1000)
  body: string;

  @IsEnum(AdminNoticeAudience)
  audience: AdminNoticeAudience;
} 