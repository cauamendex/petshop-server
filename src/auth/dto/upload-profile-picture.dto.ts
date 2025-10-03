import { IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class UploadProfilePictureDto {
  @IsString()
  @IsNotEmpty()
  base64: string;

  @IsString()
  @IsOptional()
  mimeType?: string;
}

export class UploadProfilePictureResponseDto {
  url: string;
} 