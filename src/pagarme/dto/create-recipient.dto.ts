import {
    IsString,
    IsNotEmpty,
    IsEmail,
    ValidateNested,
    IsIn,
  } from 'class-validator';
  import { Type } from 'class-transformer';
import { IsCpfOrCnpjByType } from '../../common/validators/is-cpf-or-cnpj-by-type';
  
  class BankAccountDto {
    @IsString()
    @IsNotEmpty()
    bank_code: string;
  
    @IsString()
    @IsNotEmpty()
    branch_number: string;
  
    @IsString()
    @IsNotEmpty()
    branch_check_digit: string;
  
    @IsString()
    @IsNotEmpty()
    account_number: string;
  
    @IsString()
    @IsNotEmpty()
    account_check_digit: string;
  
    @IsString()
    @IsNotEmpty()
    type: string; // 'checking' or 'savings'
  
    @IsString()
    @IsNotEmpty()
    holder_name: string;
  
    @IsString()
    @IsNotEmpty()
    holder_type: string; // 'individual' or 'company'

    @IsString()
    @IsNotEmpty()
    holder_document: string;
  }
  
  export class CreateRecipientDto {
    @IsString()
    @IsNotEmpty()
    name: string;
  
    @IsEmail()
    email: string;
    
    @IsIn(['cpf', 'cnpj'])
    document_type: 'cpf' | 'cnpj';
  
    @IsCpfOrCnpjByType()
    document: string;
  
    @ValidateNested()
    @Type(() => BankAccountDto)
    bank_account: BankAccountDto;
  }

function IsCPF(): (target: CreateRecipientDto, propertyKey: "document") => void {
    throw new Error('Function not implemented.');
}

function IsCNPJ(): (target: CreateRecipientDto, propertyKey: "document") => void {
    throw new Error('Function not implemented.');
}
  