import { Body, Controller, Get, HttpCode, Post, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { PagarmeService } from './pagarme.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { CreateRecipientDto } from './dto/create-recipient.dto';
import { BusinessesService } from '../businesses/businesses.service';

@Controller('pagarme')
export class PagarmeController {
  private readonly logger = new Logger(PagarmeController.name);

  constructor(
    private readonly pagarmeService: PagarmeService,
    private readonly businessesService: BusinessesService,
  ) {}

  @Post('/webhooks/pagarme')
  @HttpCode(200)
  handleWebhook(@Body() body) {
    try {
      this.logger.log('Webhook recebido da PagarMe');
      this.logger.debug('Webhook payload:', JSON.stringify(body, null, 2));
      
      // TODO: Implementar lógica de processamento do webhook
      // Verificar assinatura do webhook
      // Atualizar status do agendamento baseado em body.data.status
      
      return { received: true };
    } catch (error) {
      this.logger.error('Erro ao processar webhook:', error);
      throw new HttpException('Erro ao processar webhook', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Post('/create-recipient')
  async createRecipient(@Body() body: CreateRecipientDto & { businessId: string }) {
    try {
      this.logger.log(`Creating recipient for: ${body.email}, businessId: ${body.businessId}`);
      
      // Validações básicas
      if (!body.name || !body.email || !body.document) {
        throw new HttpException('Nome, email e documento são obrigatórios', HttpStatus.BAD_REQUEST);
      }

      if (!body.bank_account) {
        throw new HttpException('Dados bancários são obrigatórios', HttpStatus.BAD_REQUEST);
      }

      if (!body.businessId) {
        throw new HttpException('ID do business é obrigatório', HttpStatus.BAD_REQUEST);
      }

      // Verificar se o business existe
      const business = await this.businessesService.findOne(body.businessId);
      if (!business) {
        throw new HttpException('Business não encontrado', HttpStatus.NOT_FOUND);
      }

      // Criar recipient na PagarMe
      const recipient = await this.pagarmeService.createRecipient(body);
      
      // Salvar recipientId no business
      await this.businessesService.update(body.businessId, {
        pagarmeRecipientId: recipient.id
      });
      
      this.logger.log(`Recipient created and saved to business: ${recipient.id}`);
      return {
        success: true,
        data: recipient,
        message: 'Recipient criado com sucesso'
      };
    } catch (error) {
      this.logger.error('Erro ao criar recipient:', error);
      
      // Se o erro já é uma HttpException, apenas repassa
      if (error instanceof HttpException) {
        throw error;
      }
      
      // Senão, cria uma nova HttpException
      throw new HttpException(
        error.message || 'Erro interno ao criar recipient',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
  
  @Post('/create-order')
  async createOrder(@Body() body: CreateOrderDto) {
    try {
      this.logger.log(`Creating order - Items: ${body.items.length}, Method: ${body.payment_method}`);
      
      // Validações básicas
      if (!body.items || body.items.length === 0) {
        throw new HttpException('Deve haver pelo menos um item no pedido', HttpStatus.BAD_REQUEST);
      }

      // Validar cada item
      for (const item of body.items) {
        if (!item.amount || item.amount <= 0) {
          throw new HttpException('Valor do item deve ser maior que zero', HttpStatus.BAD_REQUEST);
        }
        
        if (!item.description) {
          throw new HttpException('Descrição do item é obrigatória', HttpStatus.BAD_REQUEST);
        }
        
        if (!item.quantity || item.quantity <= 0) {
          throw new HttpException('Quantidade do item deve ser maior que zero', HttpStatus.BAD_REQUEST);
        }
      }

      if (!body.payment_method) {
        throw new HttpException('Método de pagamento é obrigatório', HttpStatus.BAD_REQUEST);
      }

      if (!body.customer) {
        throw new HttpException('Dados do cliente são obrigatórios', HttpStatus.BAD_REQUEST);
      }

      // if (!body.businessRecipientId) {
      //   throw new HttpException('ID do recipient do negócio é obrigatório', HttpStatus.BAD_REQUEST);
      // }

      const order = await this.pagarmeService.createOrderWithSplit(body);
      
      this.logger.log(`Order created successfully: ${order.id}`);
      return {
        success: true,
        data: order,
        message: 'Pedido criado com sucesso'
      };
    } catch (error) {
      this.logger.error('Erro ao criar pedido:', error);
      
      // Se o erro já é uma HttpException, apenas repassa
      if (error instanceof HttpException) {
        throw error;
      }
      
      // Senão, cria uma nova HttpException
      throw new HttpException(
        error.message || 'Erro interno ao criar pedido',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Get('/banks')
  async listBanks() {
    try {
      this.logger.log('Fetching banks list');
      
      const banks = await this.pagarmeService.listBanks();
      
      return {
        success: true,
        data: banks,
        message: 'Lista de bancos obtida com sucesso'
      };
    } catch (error) {
      this.logger.error('Erro ao obter lista de bancos:', error);
      
      // Se o erro já é uma HttpException, apenas repassa
      if (error instanceof HttpException) {
        throw error;
      }
      
      // Senão, cria uma nova HttpException
      throw new HttpException(
        error.message || 'Erro interno ao obter lista de bancos',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  @Get('/test-connection')
  async testConnection() {
    try {
      this.logger.log('Testing PagarMe connection');
      
      const isConnected = await this.pagarmeService.testConnection();
      
      return {
        success: true,
        connected: isConnected,
        message: isConnected ? 'Conexão com PagarMe funcionando' : 'Falha na conexão com PagarMe'
      };
    } catch (error) {
      this.logger.error('Erro ao testar conexão:', error);
      
      return {
        success: false,
        connected: false,
        message: 'Erro ao testar conexão com PagarMe',
        error: error.message
      };
    }
  }

  @Get('/status')
  async getStatus() {
    try {
      const isConnected = await this.pagarmeService.testConnection();
      const hasApiKey = !!process.env.PAGARME_API_KEY;
      
      return {
        success: true,
        data: {
          connected: isConnected,
          hasApiKey: hasApiKey,
          environment: process.env.NODE_ENV || 'development',
          apiUrl: 'https://api.pagar.me/core/v5'
        },
        message: 'Status da integração PagarMe'
      };
    } catch (error) {
      this.logger.error('Erro ao obter status:', error);
      
      return {
        success: false,
        data: {
          connected: false,
          hasApiKey: !!process.env.PAGARME_API_KEY,
          environment: process.env.NODE_ENV || 'development',
          apiUrl: 'https://api.pagar.me/core/v5'
        },
        message: 'Erro ao obter status da integração',
        error: error.message
      };
    }
  }
}
