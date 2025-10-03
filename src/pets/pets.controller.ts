import { Controller, Get, Post, Body, Put, Param, Delete, UseGuards, Request, BadRequestException } from '@nestjs/common';
import { PetsService } from './pets.service';
import { CreatePetDto, UploadPetImageDto, UploadPetImageResponseDto } from './dto/create-pet.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StorageService } from '../storage/storage.service';

@Controller('pets')
@UseGuards(JwtAuthGuard)
export class PetsController {
  constructor(
    private readonly petsService: PetsService,
    private readonly storageService: StorageService,
  ) {}

  @Post()
  create(@Request() req, @Body() createPetDto: CreatePetDto) {
    return this.petsService.create(req.user.id, createPetDto);
  }

  @Get()
  findAll(@Request() req) {
    return this.petsService.findAll(req.user.id);
  }

  @Get(':id')
  findOne(@Request() req, @Param('id') id: string) {
    return this.petsService.findOne(req.user.id, id);
  }

  @Put(':id')
  update(
    @Request() req,
    @Param('id') id: string,
    @Body() updatePetDto: CreatePetDto,
  ) {
    return this.petsService.update(req.user.id, id, updatePetDto);
  }

  @Post(':id/upload-image')
  async uploadPetImage(
    @Request() req,
    @Param('id') petId: string,
    @Body() uploadPetImageDto: UploadPetImageDto,
  ): Promise<UploadPetImageResponseDto> {
    // Verificar se o usuário é dono do pet
    const pet = await this.petsService.findOne(req.user.id, petId);

    try {
      // Upload da imagem para o CDN
      const buffer = Buffer.from(uploadPetImageDto.base64, 'base64');
      const mimeType = uploadPetImageDto.mimeType || 'image/jpeg';

      const uploadResult = await this.storageService.uploadImage({
        buffer,
        mimeType,
        type: 'pet',
        folder: 'pet-pictures',
      });

      // Deletar imagem anterior se existir
      if (pet.photoUrl) {
        try {
          await this.storageService.deleteImage(pet.photoUrl, 'pet');
        } catch (error) {
          console.warn('Failed to delete old pet image:', error);
        }
      }

      // Atualizar o pet com a nova URL da imagem
      await this.petsService.updatePetImage(req.user.id, petId, uploadResult.url);

      return { url: uploadResult.url };
    } catch (error) {
      console.error('Upload error:', error);
      throw new BadRequestException('Falha no upload da imagem');
    }
  }

  @Delete(':id/delete-image')
  async deletePetImage(@Request() req, @Param('id') petId: string): Promise<{ message: string }> {
    // Verificar se o usuário é dono do pet
    const pet = await this.petsService.findOne(req.user.id, petId);

    if (!pet.photoUrl) {
      throw new BadRequestException('Pet não possui imagem');
    }

    try {
      // Deletar imagem do CDN
      await this.storageService.deleteImage(pet.photoUrl, 'pet');

      // Remover URL da imagem do banco
      await this.petsService.updatePetImage(req.user.id, petId, null);

      return { message: 'Imagem do pet removida com sucesso' };
    } catch (error) {
      console.error('Delete error:', error);
      throw new BadRequestException('Falha ao remover imagem do pet');
    }
  }

  @Delete(':id')
  remove(@Request() req, @Param('id') id: string) {
    return this.petsService.remove(req.user.id, id);
  }
} 