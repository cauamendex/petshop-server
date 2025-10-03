# Kiba Backend - Setup Guide

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- npm/yarn

### 1. Installation
```bash
# Clone repository
git clone <repository-url>
cd kiba-backend-server

# Install dependencies
yarn

# Create environment file
cp .env.example .env
```

### 2. Environment Configuration
Configure your `.env` file with the following variables:

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=kiba
DB_PASSWORD=kiba123
DB_NAME=kiba_db

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# JWT
JWT_SECRET=your-secure-jwt-secret

# Email (Brevo)
BREVO_API_KEY=your-brevo-api-key
FRONTEND_URL=http://localhost:5173

# Payments (PagarMe)
PAGARME_API_KEY=your-pagarme-api-key
PAGARME_ENCRYPTION_KEY=your-pagarme-encryption-key
PAGARME_WEBHOOK_SECRET=your-pagarme-webhook-secret


```

### 3. Start Services
```bash
# Start PostgreSQL + Redis
docker compose up -d

# if needed, reset your db
## on macOS
yarn db:reset

##on windows
yarn db:reset:windows

# Run migrations
yarn migration:run

# Seed database
yarn seed

# Start development server
yarn start:dev
```

## 📋 Available Scripts

```bash
# Development
yarn start:dev          # Start development server
yarn start:debug        # Start with debug mode

# Database
yarn migration:run      # Run pending migrations
yarn migration:check    # Check migration status
yarn seed              # Seed initial data
yarn db:reset          # Complete database reset + seed

# Production
yarn build             # Build for production
yarn start:prod        # Start production server

# Testing
yarn test              # Run tests
yarn test:e2e          # Run e2e tests
```

## 🔄 Complete Reset

If you need to start fresh:

```bash
# Linux/macOS
yarn db:reset

# Windows
yarn db:reset:windows
```

This will:
1. Stop and remove all Docker containers/volumes
2. Start fresh PostgreSQL + Redis
3. Run all migrations
4. Seed initial data

## 🏥 Health Check

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "environment": "development",
  "services": {
    "database": "connected",
    "redis": "connected"
  }
}
```

## 📊 System Features

### Core Modules
- **Authentication**: Users, businesses, staff with JWT
- **Appointments**: Booking system with hold mechanism  
- **Payments**: PagarMe integration (PIX + Credit Card)
- **Image Storage**: DigitalOcean Spaces integration
- **Email**: Brevo integration for transactional emails
- **Cache**: Redis for performance optimization
- **Rate Limiting**: API protection

### Database
- **PostgreSQL 16**: Main database
- **Redis 7**: Cache, sessions, rate limiting
- **Migrations**: Automated schema management
- **Seeding**: Initial data setup

## 🚀 Production Deployment

### DigitalOcean App Platform

1. **Connect Repository**: Link GitHub to DigitalOcean
2. **Configure Environment**: Set all environment variables
3. **Database & Redis**: Use managed services
4. **Deploy**: Auto-deploy from main branch

### Environment Variables (Production)
Ensure all environment variables are properly set in your production environment, especially:
- Strong `JWT_SECRET`
- Valid API keys for Brevo, PagarMe, DigitalOcean
- Production database/Redis URLs

## 🛠️ Troubleshooting

### Common Issues

**Port 5432 already in use:**
```bash
# Stop local PostgreSQL
brew services stop postgresql@15  # macOS
sudo systemctl stop postgresql    # Linux
net stop postgresql-x64-15       # Windows
```

**Redis connection failed:**
```bash
docker-compose restart redis
```

**Migration errors:**
```bash
yarn db:reset
```

## 📝 Important Notes

- Never commit `.env` files with real credentials
- Use `yarn db:reset` for clean start if needed
- Health endpoint includes all service statuses
- Redis is essential for production performance
- All API endpoints require proper authentication
- Image uploads automatically generate multiple sizes
- Email system uses only transactional emails (reset password, staff invites)
