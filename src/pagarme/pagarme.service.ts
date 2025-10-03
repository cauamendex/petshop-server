// pagarme.service.ts
import { Injectable, Logger, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import axios, { AxiosError, AxiosInstance } from 'axios';
import { CreateOrderDto } from './dto/create-order.dto';
import { CreateRecipientDto } from './dto/create-recipient.dto';
import * as banksData from './banks.json';

interface PagarmeErrorResponse {
  errors?: Array<{
    type: string;
    parameter_name?: string;
    message: string;
  }>;
  message?: string;
  status?: string;
}

@Injectable()
export class PagarmeService {
  private readonly logger = new Logger(PagarmeService.name);
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: 'https://api.pagar.me/core/v5',
      auth: {
        username: process.env.PAGARME_API_KEY || '',
        password: '',
      },
      timeout: 30000, // 30 segundos de timeout
    });

    // Interceptor para logs de request
    this.api.interceptors.request.use(
      (config) => {
        this.logger.debug(`PagarMe Request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        this.logger.error('PagarMe Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Interceptor para tratamento de erros de response
    this.api.interceptors.response.use(
      (response) => {
        this.logger.debug(`PagarMe Response: ${response.status} ${response.config.url}`);
        return response;
      },
      (error: AxiosError<PagarmeErrorResponse>) => {
        this.logger.error(`PagarMe Response Error: ${error.response?.status} ${error.config?.url}`, error.response?.data);
        return Promise.reject(this.mapPagarmeError(error));
      }
    );
  }

  /**
   * Mapeia erros da API da PagarMe para exceções mais amigáveis
   */
  private mapPagarmeError(error: AxiosError<PagarmeErrorResponse>): Error {
    const response = error.response;
    const data = response?.data;

    // Log detalhado do erro
    this.logger.error('PagarMe API Error:', {
      status: response?.status,
      statusText: response?.statusText,
      data: data,
      url: error.config?.url,
      method: error.config?.method,
    });

    // Se não há resposta, é erro de conexão
    if (!response) {
      this.logger.error('PagarMe Connection Error:', error.message);
      return new InternalServerErrorException('Erro de conexão com o gateway de pagamento. Tente novamente em alguns minutos.');
    }

    const status = response.status;
    const errors = data?.errors || [];
    const message = data?.message || error.message;

    // Mapeamento específico de erros da PagarMe
    switch (status) {
      case 400: // Bad Request
        return this.handleBadRequestErrors(errors, message);
      
      case 401: // Unauthorized
        this.logger.error('PagarMe Authentication Error - Check API Key');
        return new InternalServerErrorException('Erro de autenticação com o gateway de pagamento. Contacte o suporte.');
      
      case 403: // Forbidden
        return new BadRequestException('Operação não permitida. Verifique as permissões da sua conta PagarMe.');
      
      case 404: // Not Found
        return new BadRequestException('Recurso não encontrado na PagarMe.');
      
      case 422: // Unprocessable Entity
        return this.handleValidationErrors(errors, message);
      
      case 429: // Too Many Requests
        return new InternalServerErrorException('Muitas requisições. Aguarde alguns minutos e tente novamente.');
      
      case 500: // Internal Server Error
      case 502: // Bad Gateway
      case 503: // Service Unavailable
      case 504: // Gateway Timeout
        return new InternalServerErrorException('Erro interno do gateway de pagamento. Tente novamente em alguns minutos.');
      
      default:
        return new InternalServerErrorException(`Erro inesperado do gateway de pagamento (${status}): ${message}`);
    }
  }

  /**
   * Trata erros de validação (400 Bad Request)
   */
  private handleBadRequestErrors(errors: any[], fallbackMessage: string): BadRequestException {
    if (errors.length === 0) {
      return new BadRequestException(fallbackMessage || 'Dados inválidos fornecidos.');
    }

    const errorMessages = errors.map(error => {
      const paramName = error.parameter_name;
      const message = error.message;
      const type = error.type;

      // Mapeamento específico por tipo de erro
      switch (type) {
        case 'invalid_parameter':
          return this.mapInvalidParameterError(paramName, message);
        case 'missing_parameter':
          return this.mapMissingParameterError(paramName, message);
        default:
          return message || 'Erro de validação';
      }
    });

    return new BadRequestException(errorMessages.join('; '));
  }

  /**
   * Trata erros de validação mais complexos (422 Unprocessable Entity)
   */
  private handleValidationErrors(errors: any, fallbackMessage: string): BadRequestException {
    if (!errors || typeof errors !== 'object') {
      return new BadRequestException(fallbackMessage || 'Dados não puderam ser processados.');
    }

    const errorMessages: string[] = [];

    // A PagarMe retorna erros como um objeto, não array
    // Formato: { "field.name": ["mensagem1", "mensagem2"] }
    Object.keys(errors).forEach(field => {
      const fieldErrors = errors[field];
      if (Array.isArray(fieldErrors)) {
        fieldErrors.forEach(errorMsg => {
          errorMessages.push(this.mapFieldError(field, errorMsg));
        });
      } else if (typeof fieldErrors === 'string') {
        errorMessages.push(this.mapFieldError(field, fieldErrors));
      }
    });

    if (errorMessages.length === 0) {
      return new BadRequestException(fallbackMessage || 'Dados não puderam ser processados.');
    }

    return new BadRequestException(errorMessages.join('; '));
  }

  /**
   * Mapeia erros específicos de campos
   */
  private mapFieldError(field: string, message: string): string {
    const fieldMap: Record<string, string> = {
      'recipient.name': 'Nome do recebedor',
      'recipient.email': 'Email do recebedor',
      'recipient.document': 'CPF/CNPJ do recebedor',
      'recipient.default_bank_account.bank': 'Banco da conta',
      'recipient.default_bank_account.bank_code': 'Código do banco',
      'recipient.default_bank_account.branch_number': 'Número da agência',
      'recipient.default_bank_account.account_number': 'Número da conta',
      'recipient.default_bank_account.holder_name': 'Nome do titular da conta',
      'recipient.default_bank_account.holder_type': 'Tipo do titular da conta',
      'recipient.default_bank_account.type': 'Tipo da conta',
    };

    const fieldName = fieldMap[field] || field;
    return `${fieldName}: ${message}`;
  }

  /**
   * Mapeia erros de parâmetros inválidos
   */
  private mapInvalidParameterError(paramName: string, message: string): string {
    const parameterMap: Record<string, string> = {
      'email': 'Email inválido',
      'document': 'CPF/CNPJ inválido',
      'phone': 'Telefone inválido',
      'bank_account.bank_code': 'Código do banco inválido',
      'bank_account.account_number': 'Número da conta inválido',
      'bank_account.branch_number': 'Número da agência inválido',
      'bank_account.account_check_digit': 'Dígito da conta inválido',
      'bank_account.branch_check_digit': 'Dígito da agência inválido',
      'amount': 'Valor inválido',
      'card_id': 'Token do cartão inválido',
    };

    return parameterMap[paramName] || `${paramName}: ${message}`;
  }

  /**
   * Mapeia erros de parâmetros obrigatórios
   */
  private mapMissingParameterError(paramName: string, message: string): string {
    const parameterMap: Record<string, string> = {
      'name': 'Nome é obrigatório',
      'email': 'Email é obrigatório',
      'document': 'CPF/CNPJ é obrigatório',
      'bank_account': 'Dados bancários são obrigatórios',
      'bank_account.bank_code': 'Código do banco é obrigatório',
      'bank_account.account_number': 'Número da conta é obrigatório',
      'bank_account.branch_number': 'Número da agência é obrigatório',
      'amount': 'Valor é obrigatório',
    };

    return parameterMap[paramName] || `${paramName} é obrigatório`;
  }

  async createRecipient(data: CreateRecipientDto) {
    try {
      this.logger.log(`Creating recipient for email: ${data.email}`);
      
      const payload = {
        name: data.name,
        email: data.email,
        document: data.document,
        description: 'Petshop parceiro',
        type: data.document_type === 'cpf' ? 'individual' : 'company',
        default_bank_account: {
          ...data.bank_account,
          bank: data.bank_account.bank_code // A PagarMe exige tanto bank quanto bank_code
        },
        transfer_settings: {
          transfer_enabled: true,
          transfer_interval: 'weekly',
          transfer_day: 5, // sexta-feira
        },
      };

      this.logger.debug('PagarMe CreateRecipient Payload:', JSON.stringify(payload, null, 2));

      const res = await this.api.post('/recipients', payload);
      
      this.logger.log(`Recipient created successfully: ${res.data.id}`);
      return res.data;
    } catch (error) {
      this.logger.error('Failed to create recipient:', error);
      throw error; // O interceptor já tratou o erro
    }
  }

  async createOrderWithSplit(body: CreateOrderDto) {
    try {
      const {
        items,
        payment_method,
        customer,
        card_id,
        businessRecipientId,
      } = body;

      this.logger.log(`Creating order with split - Items: ${items.length}, Method: ${payment_method}`);

      // Função para extrair código de área e número do telefone
      const parsePhoneNumber = (phone: string) => {
        // Remove todos os caracteres não numéricos
        const cleanPhone = phone.replace(/\D/g, '');
        
        // Se tem 11 dígitos (DDD + 9 dígitos), é um celular com 9
        if (cleanPhone.length === 11) {
          const areaCode = cleanPhone.substring(0, 2);
          const number = cleanPhone.substring(2);
          return { area_code: areaCode, number };
        }
        
        // Se tem 10 dígitos (DDD + 8 dígitos), é um telefone fixo
        if (cleanPhone.length === 10) {
          const areaCode = cleanPhone.substring(0, 2);
          const number = cleanPhone.substring(2);
          return { area_code: areaCode, number };
        }
        
        // Fallback: usar código de São Paulo (11) se não conseguir extrair
        const areaCode = cleanPhone.length >= 2 ? cleanPhone.substring(0, 2) : '11';
        const number = cleanPhone.length > 2 ? cleanPhone.substring(2) : cleanPhone || '912345678';
        
        return { area_code: areaCode, number };
      };

      // Extrair telefone do customer ou usar fallback
      const phoneData = customer.phone ? parsePhoneNumber(customer.phone) : { area_code: '11', number: '912345678' };

      // Calcular total dos items
      const totalAmount = items.reduce((sum, item) => sum + (item.amount * item.quantity), 0);

      const payload = {
        items: items.map(item => ({
          amount: item.amount,
          description: item.description,
          quantity: item.quantity,
        })),
        customer: {
          name: customer.name,
          email: customer.email,
          document: customer.document,
          type: customer.type ?? (customer.document_type === 'cpf' ? 'individual' : 'company'),
          phones: {
            mobile_phone: {
              country_code: '55',
              area_code: phoneData.area_code,
              number: phoneData.number,
            },
          },
        },
        payments: [
          {
            payment_method, // 'credit_card' ou 'pix'
            credit_card: payment_method === 'credit_card'
              ? {
                  card_id: card_id, // token criado no frontend
                }
              : undefined,
            pix: payment_method === 'pix'
              ? {
                  expires_in: 600,
                }
              : undefined,
            ...(businessRecipientId && {
                split: [
                    {
                        recipient_id: businessRecipientId, // petshop
                        amount: Math.floor(totalAmount * 0.9), // 90% vai pro petshop
                    },
                    // {
                    //   recipient_id: process.env.PAGARME_PLATFORM_RECIPIENT, // seu recipient
                    //   amount: Math.floor(totalAmount * 0.15), // 15% vai pra sua plataforma
                    // },
                ]
            }),
          },
        ],
      };

      this.logger.debug('PagarMe CreateOrder Payload:', JSON.stringify(payload, null, 2));

      const res = await this.api.post('/orders', payload);
      
      this.logger.log(`Order created successfully: ${res.data.id}`);
      return res.data;
    } catch (error) {
      this.logger.error('Failed to create order:', error);
      throw error; // O interceptor já tratou o erro
    }
  }
  
  async listBanks() {
      return banksData;
  }

  /**
   * Método para testar a conexão com a API
   */
  async testConnection(): Promise<boolean> {
    try {
      this.logger.log('Testing PagarMe API connection');
      
      // Testa a conexão fazendo uma requisição simples para a API
      // Usando uma rota que existe na PagarMe v5
      await this.api.get('/recipients?page=1&size=1');
      
      this.logger.log('PagarMe API connection successful');
      return true;
    } catch (error) {
      this.logger.error('PagarMe API connection failed:', error);
      return false;
    }
  }
}
