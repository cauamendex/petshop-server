import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  Request,
  Patch,
  Body,
  Post,
  ForbiddenException,
  Delete,
  BadRequestException,
} from '@nestjs/common';
import { IsOptional, IsString, IsNumberString } from 'class-validator';
import { BusinessesService } from './businesses.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { UpdateOperatingHoursDto } from './dto/update-operating-hours.dto';
import {
  UploadBusinessLogoDto,
  UploadBusinessLogoResponseDto,
} from './dto/upload-business-logo.dto';
import { StorageService } from '../storage/storage.service';

export class FindAllBusinessesDto {
  @IsOptional()
  @IsNumberString()
  page?: string;

  @IsOptional()
  @IsNumberString()
  limit?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsNumberString()
  lat?: string;

  @IsOptional()
  @IsNumberString()
  lng?: string;
}

@Controller('businesses')
export class BusinessesController {
  constructor(
    private readonly businessesService: BusinessesService,
    private readonly storageService: StorageService,
  ) {}

  @Get()
  findAll(@Query() query: FindAllBusinessesDto) {
    const page = query.page ? parseInt(query.page, 10) : 1;
    const limit = query.limit ? parseInt(query.limit, 10) : 10;
    const lat = query.lat ? parseFloat(query.lat) : undefined;
    const lng = query.lng ? parseFloat(query.lng) : undefined;

    return this.businessesService.findAll({
      page,
      limit,
      search: query.search,
      category: query.category,
      userLat: lat,
      userLng: lng,
    });
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Request() req: { user: { sub: string } }) {
    const businessId = req.user.sub;
    return this.businessesService.findOne(businessId);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  async updateProfile(
    @Request() req: { user: { sub: string } },
    @Body() updateBusinessDto: UpdateBusinessDto,
  ) {
    const businessId = req.user.sub;
    return this.businessesService.update(businessId, updateBusinessDto);
  }

  @Patch('profile/operating-hours')
  @UseGuards(JwtAuthGuard)
  async updateOperatingHours(
    @Request() req: { user: { sub: string } },
    @Body() updateOperatingHoursDto: UpdateOperatingHoursDto,
  ) {
    const businessId = req.user.sub;
    return this.businessesService.updateOperatingHours(
      businessId,
      updateOperatingHoursDto,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.businessesService.findOne(id);
  }

  @Patch(':id/activate')
  @UseGuards(JwtAuthGuard)
  async activateBusiness(
    @Param('id') id: string,
    @Request() req: { user: { sub: string } },
  ) {
    // Ensure the business can only activate themselves
    if (req.user.sub !== id) {
      throw new ForbiddenException('You can only activate your own business');
    }

    return this.businessesService.activateBusiness(id);
  }

  @Patch(':id/deactivate')
  @UseGuards(JwtAuthGuard)
  async deactivateBusiness(
    @Param('id') id: string,
    @Request() req: { user: { sub: string } },
  ) {
    // Ensure the business can only deactivate themselves
    if (req.user.sub !== id) {
      throw new ForbiddenException('You can only deactivate your own business');
    }

    return this.businessesService.deactivateBusiness(id);
  }

  @Post(':id/upload-logo')
  @UseGuards(JwtAuthGuard)
  async uploadBusinessLogo(
    @Param('id') id: string,
    @Body() uploadDto: UploadBusinessLogoDto,
    @Request() req: { user: { sub: string } },
  ): Promise<UploadBusinessLogoResponseDto> {
    // Ensure the business can only upload logo for themselves
    if (req.user.sub !== id) {
      throw new ForbiddenException(
        'You can only upload logo for your own business',
      );
    }

    try {
      // Get current business to delete old logo if exists
      const currentBusiness = await this.businessesService.findOne(id);
      if (!currentBusiness) {
        throw new BadRequestException('Business not found');
      }

      // Upload image to DigitalOcean Spaces
      const buffer = Buffer.from(uploadDto.base64, 'base64');
      const mimeType = uploadDto.mimeType || 'image/jpeg';

      const uploadResult = await this.storageService.uploadImage({
        buffer,
        mimeType,
        type: 'business',
        folder: 'logos',
      });

      // 1. Update business logo URL in database + invalidate Redis cache
      await this.businessesService.updateBusinessLogo(id, uploadResult.url);
      console.log(`Logo updated in database and cache for business ${id}`);

      // 2. Delete old logo from DigitalOcean Spaces (if exists)
      if (
        currentBusiness.logo &&
        currentBusiness.logo.includes('digitaloceanspaces.com')
      ) {
        try {
          await this.storageService.deleteImage(
            currentBusiness.logo,
            'business',
          );
          console.log(`Old logo deleted from CDN for business ${id}`);
        } catch (deleteError) {
          // Log error but don't fail the upload
          console.warn(
            'Failed to delete old logo from CDN:',
            (deleteError as Error).message,
          );
        }
      }

      return uploadResult;
    } catch (error) {
      throw new BadRequestException(
        `Failed to upload logo: ${(error as Error).message}`,
      );
    }
  }

  @Delete(':id/delete-logo')
  @UseGuards(JwtAuthGuard)
  async deleteBusinessLogo(
    @Param('id') id: string,
    @Request() req: { user: { sub: string } },
  ): Promise<{ success: boolean; message: string }> {
    // Ensure the business can only delete logo for themselves
    if (req.user.sub !== id) {
      throw new ForbiddenException(
        'You can only delete logo for your own business',
      );
    }

    try {
      const business = await this.businessesService.findOne(id);
      if (!business) {
        throw new BadRequestException('Business not found');
      }

      if (!business.logo) {
        throw new BadRequestException('Business has no logo to delete');
      }

      // 1. Delete from DigitalOcean Spaces (if it's a CDN image)
      if (business.logo.includes('digitaloceanspaces.com')) {
        await this.storageService.deleteImage(business.logo, 'business');
        console.log(`Logo deleted from CDN for business ${id}`);
      }

      // 2. Remove logo URL from database + invalidate Redis cache
      await this.businessesService.updateBusinessLogo(id, null);
      console.log(`Logo removed from database and cache for business ${id}`);

      return {
        success: true,
        message: 'Logo deleted successfully',
      };
    } catch (error) {
      throw new BadRequestException(
        `Failed to delete logo: ${(error as Error).message}`,
      );
    }
  }
}
