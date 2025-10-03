import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { join } from 'path';

// Carregar variáveis de ambiente
config();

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
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432'),
    username: process.env.DATABASE_USERNAME || 'kiba',
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME || 'kiba_db',
    ...sslConfig
};

export const AppDataSource = new DataSource({
    type: 'postgres',
    ...databaseConfig,
    entities: [join(__dirname, '..', '**', '*.entity{.ts,.js}')],
    migrations: [join(__dirname, '..', 'migrations', '*{.ts,.js}')],
    synchronize: false, // Desabilitado para usar migrations
    logging: process.env.NODE_ENV === 'development',
}); 