import { Injectable, UnauthorizedException, ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User } from '../users/entities/user.entity';
import { Business } from '../businesses/entities/business.entity';
import { PasswordReset } from './entities/password-reset.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { BusinessRegisterDto } from './dto/business-register.dto';
import { BusinessLoginDto } from './dto/business-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { EmailService } from '../email/email.service';
import { ConfigService } from '@nestjs/config';
import { getPasswordResetTemplate } from '../email/templates';
import { RedisService } from '../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../redis/redis-keys.constants';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Business)
    private businessRepository: Repository<Business>,
    @InjectRepository(PasswordReset)
    private passwordResetRepository: Repository<PasswordReset>,
    private jwtService: JwtService,
    private emailService: EmailService,
    private configService: ConfigService,
    private redisService: RedisService,
  ) {}

  async register(registerDto: RegisterDto): Promise<{ user: Partial<User>; token: string; isNewUser: boolean }> {
    const existingUser = await this.usersRepository.findOne({
      where: { email: registerDto.email },
    });

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    const user = this.usersRepository.create({
      ...registerDto,
      password: hashedPassword,
    });

    await this.usersRepository.save(user);

    const { password, ...result } = user;
    const token = this.jwtService.sign({ sub: user.id, email: user.email, type: 'user' });

    // Cache da sessão do usuário
    await this.cacheUserSession(user.id, result);

    return {
      user: { ...result, addresses: [] },
      token,
      isNewUser: true,
    };
  }

  async login(loginDto: LoginDto): Promise<{ user: Partial<User>; token: string; isNewUser: boolean }> {
    const user = await this.usersRepository.findOne({
      where: { email: loginDto.email },
      relations: ['addresses'],
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const { password, ...result } = user;
    const token = this.jwtService.sign({ sub: user.id, email: user.email, type: 'user' });

    // Cache da sessão do usuário
    await this.cacheUserSession(user.id, result);

    return {
      user: result,
      token,
      isNewUser: false,
    };
  }

  async businessRegister(businessRegisterDto: BusinessRegisterDto): Promise<{ business: Partial<Business>; token: string; isNewUser: boolean }> {
    const existingBusiness = await this.businessRepository.findOne({
      where: { email: businessRegisterDto.email },
    });

    if (existingBusiness) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(businessRegisterDto.password, 10);

    const business = this.businessRepository.create({
      name: businessRegisterDto.businessName,
      ownerName: businessRegisterDto.ownerName,
      email: businessRegisterDto.email,
      phone: businessRegisterDto.phone,
      password: hashedPassword,
      type: businessRegisterDto.type,
      isActive: false,
    });

    await this.businessRepository.save(business);

    const { password, ...result } = business;
    const token = this.jwtService.sign({ sub: business.id, email: business.email, type: 'business' });

    // Cache da sessão do business
    await this.cacheBusinessSession(business.id, result);

    return {
      business: result,
      token,
      isNewUser: true,
    };
  }

  async businessLogin(businessLoginDto: BusinessLoginDto): Promise<{ business: Partial<Business>; token: string; isNewUser: boolean }> {
    const business = await this.businessRepository.findOne({
      where: { email: businessLoginDto.email },
      relations: ['address', 'services', 'operatingHours'],
    });

    if (!business) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(businessLoginDto.password, business.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const { password, ...result } = business;
    
    // Determinar duração do token baseado em rememberMe
    const expiresIn = businessLoginDto.rememberMe ? '30d' : '7d'; // 30 dias se lembrar, senão 7 dias
    
    const token = this.jwtService.sign(
      { sub: business.id, email: business.email, type: 'business' },
      { expiresIn }
    );

    // Cache da sessão do business com TTL adequado
    const sessionTTL = businessLoginDto.rememberMe ? REDIS_TTL.LONG_SESSION : REDIS_TTL.SESSION;
    await this.cacheBusinessSession(business.id, result, sessionTTL);

    return {
      business: result,
      token,
      isNewUser: false,
    };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto): Promise<{ message: string }> {
    const { email, userType } = forgotPasswordDto;

    // Verificar se o usuário existe
    let user: User | Business | null = null;
    let actualUserType: 'user' | 'business' = 'user';
    let userName: string | undefined;

    if (userType === 'business' || !userType) {
      user = await this.businessRepository.findOne({ where: { email } });
      if (user) {
        actualUserType = 'business';
        userName = (user as Business).ownerName;
      }
    }

    if (!user && (userType === 'user' || !userType)) {
      user = await this.usersRepository.findOne({ where: { email } });
      if (user) {
        actualUserType = 'user';
        userName = (user as User).name;
      }
    }

    if (!user) {
      user = await this.usersRepository.findOne({ where: { email } });
      if (user) {
        actualUserType = 'user';
        userName = (user as User).name;
      }
    }

    if (!user) {
      // Por segurança, retornamos sucesso mesmo que o email não exista
      return { message: 'Se o email estiver cadastrado, você receberá instruções para redefinir sua senha.' };
    }

    // Limpar tokens antigos expirados
    await this.passwordResetRepository.delete({
      email,
      expiresAt: LessThan(new Date()),
    });

    // Invalidar tokens existentes não utilizados
    await this.passwordResetRepository.update(
      { email, used: false },
      { used: true }
    );

    // Gerar novo token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // Expira em 1 hora

    // Salvar token no banco
    const passwordReset = this.passwordResetRepository.create({
      email,
      token: resetToken,
      expiresAt,
      userType: actualUserType,
      used: false,
    });

    await this.passwordResetRepository.save(passwordReset);

    // Enviar email usando novo sistema
    try {
      const frontendUrl = this.configService.get<string>('FRONTEND_URL');
      const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;
      
      const template = getPasswordResetTemplate({ resetUrl, userName });
      
      await this.emailService.sendEmail({
        to: email,
        toName: userName,
        template
      });
    } catch (error) {
      console.error('Erro ao enviar email de recuperação:', error);
      throw new BadRequestException('Erro ao enviar email de recuperação de senha');
    }

    return { message: 'Se o email estiver cadastrado, você receberá instruções para redefinir sua senha.' };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<{ message: string }> {
    const { token, newPassword } = resetPasswordDto;

    // Buscar token válido
    const passwordReset = await this.passwordResetRepository.findOne({
      where: {
        token,
        used: false,
      },
    });

    if (!passwordReset) {
      throw new BadRequestException('Token inválido ou expirado');
    }

    // Verificar se o token ainda é válido
    if (passwordReset.expiresAt < new Date()) {
      throw new BadRequestException('Token expirado');
    }

    // Buscar o usuário
    let user: User | Business | null = null;
    if (passwordReset.userType === 'business') {
      user = await this.businessRepository.findOne({ where: { email: passwordReset.email } });
    } else {
      user = await this.usersRepository.findOne({ where: { email: passwordReset.email } });
    }

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    // Atualizar senha
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    if (passwordReset.userType === 'business') {
      await this.businessRepository.update(user.id, { password: hashedPassword });
    } else {
      await this.usersRepository.update(user.id, { password: hashedPassword });
    }

    // Marcar token como usado
    await this.passwordResetRepository.update(passwordReset.id, { used: true });

    return { message: 'Senha redefinida com sucesso' };
  }

  async logout(userId: string): Promise<void> {
    // In a real application, you might want to:
    // 1. Add the token to a blacklist
    // 2. Clear any refresh tokens
    // 3. Update user's last logout time
    // For now, we'll just return void as the client will handle token removal
    return;
  }

  async validateUser(id: string): Promise<User | null> {
    // Tentar buscar do cache primeiro
    const cachedUser = await this.redisService.getJson<User>(REDIS_KEYS.USER_SESSION(id));
    if (cachedUser) {
      return cachedUser;
    }

    // Se não estiver no cache, buscar do banco
    const user = await this.usersRepository.findOne({
      where: { id },
    });

    if (user) {
      // Cache a sessão por 7 dias
      const { password, ...userWithoutPassword } = user;
      await this.cacheUserSession(id, userWithoutPassword);
      return userWithoutPassword as User;
    }

    return null;
  }

  async getUserProfile(id: string): Promise<User | null> {
    // Buscar usuário com relações para perfil completo
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: ['addresses', 'pets'],
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    // Remover senha do retorno
    const { password, ...userWithoutPassword } = user;
    return userWithoutPassword as User;
  }

  async validateBusiness(id: string): Promise<Business> {
    // Tentar buscar do cache primeiro
    const cachedBusiness = await this.redisService.getJson<Business>(REDIS_KEYS.BUSINESS_SESSION(id));
    if (cachedBusiness) {
      return cachedBusiness;
    }

    // Se não estiver no cache, buscar do banco
    const business = await this.businessRepository.findOne({
      where: { id },
      relations: ['address', 'services', 'operatingHours'],
    });

    if (!business) {
      throw new UnauthorizedException('Business not found');
    }

    // Cache a sessão por 7 dias
    const { password, ...businessWithoutPassword } = business;
    await this.cacheBusinessSession(id, businessWithoutPassword);
    return businessWithoutPassword as Business;
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    const isOldPasswordValid = await bcrypt.compare(changePasswordDto.currentPassword, user.password);
    if (!isOldPasswordValid) {
      throw new BadRequestException('Senha atual incorreta');
    }

    const hashedNewPassword = await bcrypt.hash(changePasswordDto.newPassword, 10);
    
    await this.usersRepository.update(userId, {
      password: hashedNewPassword,
    });

    // Invalidar cache da sessão para forçar novo login
    await this.invalidateUserSession(userId);

    return { message: 'Senha alterada com sucesso' };
  }

  async updateUserDocument(userId: string, document: string): Promise<{ message: string }> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    await this.usersRepository.update(userId, {
      document,
    });

    // Invalidar cache da sessão para refletir mudanças
    await this.invalidateUserSession(userId);

    return { message: 'CPF atualizado com sucesso' };
  }

  async updateUserPersonalInfo(userId: string, updateData: { name?: string; birthDate?: string }): Promise<{ message: string }> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    const updateObject: any = {};
    if (updateData.name) {
      updateObject.name = updateData.name;
    }
    if (updateData.birthDate) {
      updateObject.birthDate = updateData.birthDate;
    }

    await this.usersRepository.update(userId, updateObject);

    // Invalidar cache da sessão para refletir mudanças
    await this.invalidateUserSession(userId);

    return { message: 'Informações pessoais atualizadas com sucesso' };
  }

  async updateUserProfilePicture(userId: string, profilePictureUrl: string | null): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    // Atualizar apenas o campo profilePicture (converte null para undefined para o TypeORM)
    await this.usersRepository.update(userId, { profilePicture: profilePictureUrl ?? undefined });

    // Invalidar cache da sessão para refletir mudanças
    await this.invalidateUserSession(userId);

    // Retornar usuário atualizado
    const updatedUser = await this.usersRepository.findOne({
      where: { id: userId },
      relations: ['addresses', 'pets'],
    });

    if (!updatedUser) {
      throw new NotFoundException('Usuário não encontrado após atualização');
    }

    // Remover senha do retorno
    const { password, ...userWithoutPassword } = updatedUser;
    return userWithoutPassword as User;
  }

  /**
   * Cache da sessão do usuário
   */
  private async cacheUserSession(userId: string, user: Partial<User>): Promise<void> {
    try {
      await this.redisService.setJson(REDIS_KEYS.USER_SESSION(userId), user, REDIS_TTL.SESSION);
    } catch (error) {
      console.error('Error caching user session:', error);
      // Não falhar a operação se o cache falhar
    }
  }

  /**
   * Cache da sessão do business
   */
  private async cacheBusinessSession(businessId: string, business: Partial<Business>, ttl: number = REDIS_TTL.SESSION): Promise<void> {
    try {
      await this.redisService.setJson(REDIS_KEYS.BUSINESS_SESSION(businessId), business, ttl);
    } catch (error) {
      console.error('Error caching business session:', error);
      // Não falhar a operação se o cache falhar
    }
  }

  /**
   * Invalidar sessão do usuário
   */
  async invalidateUserSession(userId: string): Promise<void> {
    try {
      await this.redisService.del(REDIS_KEYS.USER_SESSION(userId));
    } catch (error) {
      console.error('Error invalidating user session:', error);
    }
  }

  /**
   * Invalidar sessão do business
   */
  async invalidateBusinessSession(businessId: string): Promise<void> {
    try {
      await this.redisService.del(REDIS_KEYS.BUSINESS_SESSION(businessId));
    } catch (error) {
      console.error('Error invalidating business session:', error);
    }
  }
} 