import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
  path: string;
  statusCode: number;
}

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  private readonly logger = new Logger(ResponseInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const { method, url } = request;
    const startTime = Date.now();

    // Log da requisição em ambiente de desenvolvimento
    if (process.env.NODE_ENV === 'development') {
      this.logger.debug(`${method} ${url}`);
    }

    return next.handle().pipe(
      map((data) => {
        const responseTime = Date.now() - startTime;
        
        // Estrutura padronizada da resposta
        const apiResponse: ApiResponse<T> = {
          success: true,
          data,
          timestamp: new Date().toISOString(),
          path: url,
          statusCode: response.statusCode,
        };

        // Log da resposta em ambiente de desenvolvimento
        if (process.env.NODE_ENV === 'development') {
          this.logger.debug(`${method} ${url} - ${response.statusCode} - ${responseTime}ms`);
        }

        return apiResponse;
      }),
      tap({
        error: (error) => {
          const responseTime = Date.now() - startTime;
          
          // Log de erro em ambiente de desenvolvimento
          if (process.env.NODE_ENV === 'development') {
            this.logger.error(`${method} ${url} - Error - ${responseTime}ms - ${error.message}`);
          }
        },
      }),
    );
  }
} 