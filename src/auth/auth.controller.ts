import { Controller, Post, Body, UseGuards, Request, HttpCode, HttpStatus, UseInterceptors, Req, Get, Patch, Delete, BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { BusinessRegisterDto } from './dto/business-register.dto';
import { BusinessLoginDto } from './dto/business-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateUserDocumentDto } from './dto/update-user-document.dto';
import { UpdateUserPersonalInfoDto } from './dto/update-user-personal-info.dto';
import { UploadProfilePictureDto, UploadProfilePictureResponseDto } from './dto/upload-profile-picture.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { StaffService } from '../staff/staff.service';
import { StaffLoginDto } from '../staff/dto/staff-login.dto';
import { RateLimitInterceptor } from './interceptors/rate-limit.interceptor';
import { StorageService } from '../storage/storage.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly staffService: StaffService,
    private readonly storageService: StorageService,
  ) {}

  @Post('register')
  @UseInterceptors(RateLimitInterceptor)
  async register(@Body() registerDto: RegisterDto, @Req() req: any) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(RateLimitInterceptor)
  async login(@Body() loginDto: LoginDto, @Req() req: any) {
    return this.authService.login(loginDto);
  }

  @Post('business/register')
  @UseInterceptors(RateLimitInterceptor)
  async businessRegister(@Body() businessRegisterDto: BusinessRegisterDto, @Req() req: any) {
    return this.authService.businessRegister(businessRegisterDto);
  }

  @Post('business/login')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(RateLimitInterceptor)
  async businessLogin(@Body() businessLoginDto: BusinessLoginDto, @Req() req: any) {
    return this.authService.businessLogin(businessLoginDto);
  }

  @Post('staff/login')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(RateLimitInterceptor)
  async staffLogin(@Body() staffLoginDto: StaffLoginDto, @Req() req: any) {
    return this.staffService.staffLogin(staffLoginDto);
  }

  @Post('forgot-password')
  @UseInterceptors(RateLimitInterceptor)
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto, @Req() req: any) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post('reset-password')
  @UseInterceptors(RateLimitInterceptor)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto, @Req() req: any) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(@Request() req, @Body() changePasswordDto: ChangePasswordDto) {
    const userId = req.user.sub;
    return this.authService.changePassword(userId, changePasswordDto);
  }

  @Patch('update-document')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateDocument(@Request() req, @Body() updateDocumentDto: UpdateUserDocumentDto) {
    const userId = req.user.sub;
    return this.authService.updateUserDocument(userId, updateDocumentDto.document);
  }

  @Patch('update-personal-info')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updatePersonalInfo(@Request() req, @Body() updatePersonalInfoDto: UpdateUserPersonalInfoDto) {
    const userId = req.user.sub;
    return this.authService.updateUserPersonalInfo(userId, updatePersonalInfoDto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(@Request() req) {
    await this.authService.logout(req.user.id);
    return { message: 'Logged out successfully' };
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Request() req) {
    // Para usuários normais (não business/staff)
    const userId = req.user.sub;
    return this.authService.getUserProfile(userId);
  }

  @Post('upload-profile-picture')
  @UseGuards(JwtAuthGuard)
  async uploadProfilePicture(
    @Body() uploadDto: UploadProfilePictureDto,
    @Request() req: any,
  ): Promise<UploadProfilePictureResponseDto> {
    const userId = req.user.sub;

    // Verificar se é um usuário normal (não business/staff)
    if (req.user.userType !== 'user') {
      throw new ForbiddenException('Only regular users can upload profile pictures');
    }

    try {
      // Buscar usuário atual para deletar foto antiga se existir
      const currentUser = await this.authService.getUserProfile(userId);
      if (!currentUser) {
        throw new BadRequestException('User not found');
      }

      // Upload da imagem para DigitalOcean Spaces
      const buffer = Buffer.from(uploadDto.base64, 'base64');
      const mimeType = uploadDto.mimeType || 'image/jpeg';

      const uploadResult = await this.storageService.uploadImage({
        buffer,
        mimeType,
        type: 'profile',
        folder: 'profile-pictures',
      });

      // 1. Atualizar URL da foto de perfil no banco + invalidar cache Redis
      await this.authService.updateUserProfilePicture(userId, uploadResult.url);
      console.log(`Profile picture updated in database and cache for user ${userId}`);

      // 2. Deletar foto antiga do DigitalOcean Spaces (se existir)
      if (currentUser.profilePicture && currentUser.profilePicture.includes('digitaloceanspaces.com')) {
        try {
          await this.storageService.deleteImage(currentUser.profilePicture, 'profile');
          console.log(`Old profile picture deleted from CDN for user ${userId}`);
        } catch (deleteError) {
          // Log error but don't fail the upload
          console.warn('Failed to delete old profile picture from CDN:', deleteError.message);
        }
      }

      return uploadResult;
    } catch (error) {
      throw new BadRequestException(`Failed to upload profile picture: ${error.message}`);
    }
  }

  @Delete('delete-profile-picture')
  @UseGuards(JwtAuthGuard)
  async deleteProfilePicture(
    @Request() req: any,
  ): Promise<{ success: boolean; message: string }> {
    const userId = req.user.sub;

    // Verificar se é um usuário normal (não business/staff)
    if (req.user.userType !== 'user') {
      throw new ForbiddenException('Only regular users can delete profile pictures');
    }

    try {
      const user = await this.authService.getUserProfile(userId);
      if (!user) {
        throw new BadRequestException('User not found');
      }

      if (!user.profilePicture) {
        throw new BadRequestException('User has no profile picture to delete');
      }

      // 1. Deletar do DigitalOcean Spaces (se for uma imagem do CDN)
      if (user.profilePicture.includes('digitaloceanspaces.com')) {
        await this.storageService.deleteImage(user.profilePicture, 'profile');
        console.log(`Profile picture deleted from CDN for user ${userId}`);
      }

      // 2. Remover URL da foto de perfil do banco + invalidar cache Redis
      await this.authService.updateUserProfilePicture(userId, null);
      console.log(`Profile picture removed from database and cache for user ${userId}`);

      return {
        success: true,
        message: 'Profile picture deleted successfully',
      };
    } catch (error) {
      throw new BadRequestException(`Failed to delete profile picture: ${error.message}`);
    }
  }
} 