import { IsString, IsOptional, IsEmail, IsEnum, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { BusinessType } from '../../common/enums/business-type.enum';

export class UpdateBusinessAddressDto {
  @IsString()
  @IsOptional()
  street?: string;

  @IsString()
  @IsOptional()
  number?: string;

  @IsString()
  @IsOptional()
  complement?: string;

  @IsString()
  @IsOptional()
  neighborhood?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  zipCode?: string;
}

export class UpdateBusinessDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  ownerName?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(BusinessType)
  @IsOptional()
  type?: BusinessType;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  logo?: string;

  @ValidateNested()
  @Type(() => UpdateBusinessAddressDto)
  @IsOptional()
  address?: UpdateBusinessAddressDto;

  @IsString()
  @IsOptional()
  pagarmeRecipientId?: string;
} 