import { IsNumber, IsIn, IsObject, IsOptional, IsString, IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

class OrderItem {
  @IsNumber()
  amount: number;

  @IsString()
  description: string;

  @IsNumber()
  quantity: number;
}

export class CreateOrderDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => OrderItem)
    items: OrderItem[];
  
    @IsIn(['credit_card', 'pix'])
    payment_method: string;
  
    @IsObject()
    customer: {
      name: string;
      email: string;
      document: string;
      document_type: 'cpf' | 'cnpj';
      type?: string;
      phone?: string;
    };
  
    @IsOptional()
    @IsString()
    card_id?: string;
  
    @IsOptional()
    @IsString()
    businessRecipientId: string;
  }