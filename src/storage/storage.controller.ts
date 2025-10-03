import { Controller, Post, Delete, Body, UseGuards, UseInterceptors, UploadedFile, BadRequestException, Query } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StorageService, UploadResult } from './storage.service';

@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload-base64')
  @UseGuards(JwtAuthGuard)
  async uploadBase64(
    @Body()
    body: {
      base64: string;
      mimeType?: string;
      type: 'profile' | 'pet' | 'business';
      folder?: string;
    },
  ): Promise<UploadResult> {
    try {
      const buffer = Buffer.from(body.base64, 'base64');
      const mimeType = body.mimeType || 'image/jpeg';

      return await this.storageService.uploadImage({
        buffer,
        mimeType,
        type: body.type,
        folder: body.folder,
      });
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post('upload-file')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('type') type: 'profile' | 'pet' | 'business',
    @Body('folder') folder?: string,
  ): Promise<UploadResult> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    if (!type) {
      throw new BadRequestException('Type is required');
    }

    try {
      return await this.storageService.uploadImage({
        buffer: file.buffer,
        mimeType: file.mimetype,
        type,
        folder,
      });
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Delete('delete-image')
  @UseGuards(JwtAuthGuard)
  async deleteImage(
    @Query('url') url: string,
    @Query('type') type: 'profile' | 'pet' | 'business',
  ): Promise<{ success: boolean; message: string }> {
    if (!url || !type) {
      throw new BadRequestException('URL and type are required');
    }

    try {
      await this.storageService.deleteImage(url, type);
      return {
        success: true,
        message: 'Image deleted successfully',
      };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  // Endpoint para compatibilidade com código existente
  @Post('upload-legacy')
  @UseGuards(JwtAuthGuard)
  async uploadLegacy(
    @Body()
    body: {
      base64: string;
      mimeType?: string;
      type: 'profile' | 'pet' | 'business';
    },
  ): Promise<{ url: string }> {
    try {
      const buffer = Buffer.from(body.base64, 'base64');
      const mimeType = body.mimeType || 'image/jpeg';

      const url = await this.storageService.uploadFile({
        buffer,
        mimeType,
        type: body.type,
      });

      return { url };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}
