import { Injectable, NestInterceptor, ExecutionContext, CallHandler, HttpException, HttpStatus } from '@nestjs/common';
import { Observable } from 'rxjs';
import { RedisService } from '../../redis/redis.service';
import { REDIS_KEYS, REDIS_TTL } from '../../redis/redis-keys.constants';

@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(private redisService: RedisService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const ip = request.ip || request.connection.remoteAddress || 'unknown';
    const endpoint = request.route?.path || request.url;
    
    // Criar chave de rate limiting baseada no IP e endpoint
    const rateLimitKey = REDIS_KEYS.RATE_LIMIT(ip, endpoint);
    
    try {
      // Verificar quantas tentativas já foram feitas
      const attempts = await this.redisService.get(rateLimitKey);
      const currentAttempts = attempts ? parseInt(attempts) : 0;
      
      // Limite: 5 tentativas por hora para rotas de auth
      const maxAttempts = 5;
      
      if (currentAttempts >= maxAttempts) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: 'Muitas tentativas. Tente novamente em 1 hora.',
            error: 'Too Many Requests'
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
      
      // Incrementar contador de tentativas
      if (currentAttempts === 0) {
        // Primeira tentativa - definir TTL de 1 hora
        await this.redisService.set(rateLimitKey, '1', REDIS_TTL.RATE_LIMIT);
      } else {
        // Incrementar tentativas existentes
        await this.redisService.incr(rateLimitKey);
      }
      
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      // Se o Redis falhar, permitir a requisição mas logar o erro
      console.error('Rate limiting error:', error);
    }
    
    return next.handle();
  }
} 