import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { StaffPermission } from '../../staff/entities/staff.entity';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class BusinessOrStaffAuthGuard extends JwtAuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // First check JWT authentication
    const isAuthenticated = await super.canActivate(context);
    if (!isAuthenticated) {
      return false;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    // Business owners always have access
    if (user.userType === 'business') {
      return true;
    }

    // Check if user is staff
    if (user.userType !== 'staff') {
      throw new ForbiddenException('Acesso restrito a funcionários e business owners');
    }

    // Get required permissions from metadata
    const requiredPermissions = this.reflector.get<StaffPermission[]>(PERMISSIONS_KEY, context.getHandler()) || [];
    
    // If no specific permissions required, just check if user is staff
    if (requiredPermissions.length === 0) {
      return true;
    }

    // Check if staff has required permissions
    const staffPermissions = user.permissions || [];
    const hasPermission = requiredPermissions.some(permission => 
      staffPermissions.includes(permission)
    );

    if (!hasPermission) {
      throw new ForbiddenException('Permissões insuficientes');
    }

    return true;
  }
} 