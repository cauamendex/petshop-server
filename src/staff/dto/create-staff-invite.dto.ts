import { IsEmail, IsString, IsEnum, IsOptional, IsArray } from 'class-validator';
import { StaffRole, StaffPermission } from '../entities/staff.entity';

export class CreateStaffInviteDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsEnum(StaffRole)
  role: StaffRole;

  @IsOptional()
  @IsArray()
  @IsEnum(StaffPermission, { each: true })
  permissions?: StaffPermission[];
} 