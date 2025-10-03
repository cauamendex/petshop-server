import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  url?: string;
}

export const createRedisConfig = (configService: ConfigService): RedisConfig => {
  const redisUrl = configService.get<string>('REDIS_URL');
  const redisHost = configService.get<string>('REDIS_HOST', 'localhost');
  const redisPort = configService.get<number>('REDIS_PORT', 6379);
  const redisPassword = configService.get<string>('REDIS_PASSWORD');

  return {
    url: redisUrl,
    host: redisHost,
    port: redisPort,
    password: redisPassword,
  };
};

export const createRedisClient = (config: RedisConfig): Redis => {
  // Se temos REDIS_URL (DigitalOcean), use ela
  if (config.url) {
    return new Redis(config.url, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });
  }

  // Configuração manual para desenvolvimento local
  return new Redis({
    host: config.host,
    port: config.port,
    password: config.password,
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
}; 