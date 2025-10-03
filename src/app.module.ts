import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AddressModule } from './address/address.module';
import { PetsModule } from './pets/pets.module';
import { BreedsModule } from './breeds/breeds.module';
import { CategoriesModule } from './categories/categories.module';
import { BusinessesModule } from './businesses/businesses.module';
import { ServicesModule } from './services/services.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { StaffModule } from './staff/staff.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EmailModule } from './email/email.module';
import { ReviewsModule } from './reviews/reviews.module';
import { RedisModule } from './redis/redis.module';
import { PaymentsModule } from './payments/payments.module';
import { PagarmeModule } from './pagarme/pagarme.module';
import { BusinessFeedbackModule } from './feedback/business-feedback.module';
import { AdminNoticesModule } from './admin/admin-notices.module';
import { StorageModule } from './storage/storage.module';
import { GeoModule } from './geo/geo.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        // Para produção e staging, desabilitar verificação SSL rigorosa (DigitalOcean usa certificados self-signed)
        if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
          process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
        }

        // Configuração SSL para produção e staging
        const isCloudEnvironment = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        const sslConfig = isCloudEnvironment ? {
          ssl: {
            rejectUnauthorized: false,
            // Aceita certificados self-signed da DigitalOcean
            checkServerIdentity: () => undefined
          }
        } : {};

        // Usar DATABASE_URL se disponível (produção), senão usar variáveis individuais (desenvolvimento)
        const databaseConfig = process.env.DATABASE_URL ? {
          url: process.env.DATABASE_URL,
          ...sslConfig
        } : {
          host: configService.get('DATABASE_HOST'),
          port: configService.get('DATABASE_PORT'),
          username: configService.get('DATABASE_USERNAME'),
          password: configService.get('DATABASE_PASSWORD'),
          database: configService.get('DATABASE_NAME'),
          ...sslConfig
        };

        return {
          type: 'postgres',
          ...databaseConfig,
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          synchronize: false,
        };
      },
      inject: [ConfigService],
    }),
    RedisModule,
    AuthModule,
    UsersModule,
    AddressModule,
    PetsModule,
    BreedsModule,
    CategoriesModule,
    BusinessesModule,
    ServicesModule,
    AppointmentsModule,
    StaffModule,
    NotificationsModule,
    EmailModule,
    ReviewsModule,
    PaymentsModule,
    PagarmeModule,
    BusinessFeedbackModule,
    AdminNoticesModule,
    StorageModule,
    GeoModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
