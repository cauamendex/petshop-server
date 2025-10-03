import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth.service';
import { StaffService } from '../../staff/staff.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private authService: AuthService,
    private staffService: StaffService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error('JWT_SECRET is not defined');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: any) {
    // Check if it's a staff token (has staffId and businessId)
    if (payload.staffId && payload.businessId) {
      const staff = await this.staffService.validateStaff(payload.staffId);
      if (!staff) {
        throw new UnauthorizedException();
      }
      return { 
        ...payload, 
        userType: 'staff',
        staffId: payload.staffId,
        businessId: payload.businessId,
        role: payload.role,
        permissions: payload.permissions
      };
    }
    // Check if it's a business token based on the 'type' field
    else if (payload.type === 'business') {
      const business = await this.authService.validateBusiness(payload.sub);
      if (!business) {
        throw new UnauthorizedException();
      }
      return { ...business, sub: business.id, userType: 'business' };
    } 
    // Regular user token
    else {
      const user = await this.authService.validateUser(payload.sub);
      if (!user) {
        throw new UnauthorizedException();
      }
      return { ...user, sub: user.id, userType: 'user' };
    }
  }
} 