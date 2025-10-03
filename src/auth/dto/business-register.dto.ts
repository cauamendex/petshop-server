import { IsEmail, IsString, MinLength, IsNotEmpty, IsEnum, IsOptional } from 'class-validator';
import { BusinessType } from '../../common/enums/business-type.enum';

export class BusinessRegisterDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  businessName: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  ownerName: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;

  @IsEnum(BusinessType)
  @IsOptional()
  type?: BusinessType = BusinessType.PETSHOP;
} 