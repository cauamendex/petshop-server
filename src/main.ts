import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { BreedsService } from './breeds/breeds.service';
import { HttpExceptionFilter } from './common';
import { RedisService } from './redis/redis.service';
import * as bodyParser from 'body-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // Configurar filter global para padronizar erros
  app.useGlobalFilters(new HttpExceptionFilter());

  app.use(bodyParser.json({ limit: '5mb' }));
  app.use(bodyParser.urlencoded({ limit: '5mb', extended: true }));
  
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));
  
  app.enableCors({
    origin: [
      'http://localhost:5173', // Development
      'http://localhost:4173', // Preview
    ],
    credentials: true,
  });

  // Seed breeds data
  const breedsService = app.get(BreedsService);
  await breedsService.seedBreeds();

  // Get Redis service for health check
  const redisService = app.get(RedisService);

  // Health check endpoint with Redis status
  app.use('/health', async (req, res) => {
    const timestamp = new Date().toISOString();
    const environment = process.env.NODE_ENV || 'development';
    
    // Check Redis connection
    let redisStatus = 'disconnected';
    try {
      const redisPing = await redisService.ping();
      redisStatus = redisPing === 'PONG' ? 'connected' : 'error';
    } catch (error) {
      redisStatus = 'error';
    }

    res.status(200).json({ 
      status: 'ok', 
      timestamp,
      environment,
      services: {
        database: 'connected', // Assumindo que chegou até aqui, o DB está conectado
        redis: redisStatus,
      }
    });
  });

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  
  console.log(`🚀 Application is running on: http://localhost:${port}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`📊 Health check: http://localhost:${port}/health`);
}
bootstrap();
