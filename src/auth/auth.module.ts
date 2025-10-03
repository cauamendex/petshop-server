import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { User } from '../users/entities/user.entity';
import { Business } from '../businesses/entities/business.entity';
import { PasswordReset } from './entities/password-reset.entity';
import { JwtStrategy } from './strategies/jwt.strategy';
import { StaffModule } from '../staff/staff.module';
import { StaffAuthGuard } from './guards/staff-auth.guard';
import { BusinessOrStaffAuthGuard } from './guards/business-or-staff-auth.guard';
import { EmailModule } from '../email/email.module';
import { RedisModule } from '../redis/redis.module';
import { StorageModule } from '../storage/storage.module';
import { RateLimitInterceptor } from './interceptors/rate-limit.interceptor';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Business, PasswordReset]),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET environment variable is required');
        }
        return {
          secret,
          signOptions: { expiresIn: '7d' },
        };
      },
      inject: [ConfigService],
    }),
    forwardRef(() => StaffModule),
    EmailModule,
    RedisModule,
    StorageModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, StaffAuthGuard, BusinessOrStaffAuthGuard, RateLimitInterceptor],
  exports: [AuthService, StaffAuthGuard, BusinessOrStaffAuthGuard, RateLimitInterceptor],
})
export class AuthModule {} 