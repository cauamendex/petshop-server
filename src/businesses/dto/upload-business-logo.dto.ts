import { IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class UploadBusinessLogoDto {
  @IsString()
  @IsNotEmpty()
  base64: string;

  @IsString()
  @IsOptional()
  mimeType?: string;
}

export class UploadBusinessLogoResponseDto {
  url: string;
} 