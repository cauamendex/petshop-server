import { SetMetadata } from '@nestjs/common';
import { StaffPermission } from '../../staff/entities/staff.entity';

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: StaffPermission[]) => SetMetadata(PERMISSIONS_KEY, permissions); 