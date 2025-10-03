import { PartialType } from '@nestjs/mapped-types';
import { CreateAdminNoticeDto } from './create-admin-notice.dto';

export class UpdateAdminNoticeDto extends PartialType(CreateAdminNoticeDto) {} 