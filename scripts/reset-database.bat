@echo off
REM Kiba Database Reset Script - Windows Version
REM This script completely resets the PostgreSQL database and Redis cache in Docker

echo 🔄 Starting complete database and Redis reset...

REM Step 1: Stop and remove everything
echo 📦 Stopping Docker containers...
docker-compose down

echo 🗑️  Removing containers, networks, and volumes...
docker-compose down -v

echo 🧹 Removing specific volumes...
docker volume rm kiba-postgres-data 2>nul
docker volume rm kiba-redis-data 2>nul

echo 🧽 Cleaning up orphaned containers...
docker container prune -f

REM Step 2: Optional - Clean Docker images
set /p choice=🤔 Do you want to remove PostgreSQL and Redis images for fresh download? (y/N): 
if /i "%choice%"=="y" (
    echo 🖼️  Removing PostgreSQL and Redis images...
    docker rmi postgres:16-alpine 2>nul
    docker rmi redis:7-alpine 2>nul
)

REM Step 3: Start fresh database and Redis
echo 🚀 Starting fresh database and Redis containers...
docker-compose up -d

echo ⏳ Waiting for services to be ready...
timeout /t 15 /nobreak >nul

echo ✅ Verifying services status...
docker-compose ps

REM Step 4: Test Redis connection
echo 🔍 Testing Redis connection...
docker-compose exec -T redis redis-cli ping || echo ⚠️  Redis not responding (this is optional for development)

REM Step 5: Clear any existing migration records (if database was partially created)
echo 🧹 Clearing any existing migration records...
docker-compose exec -T postgres psql -U kiba -d kiba_db -c "DROP TABLE IF EXISTS migrations;" 2>nul

REM Step 6: Run migrations from scratch
echo 📋 Running migrations from scratch...
npm run migration:run

REM Step 7: Verify setup
echo 🔍 Checking migration status...
npm run migration:check

REM Step 8: Run seed to populate database with initial data
echo 🌱 Seeding database with initial data...
npm run seed

echo.
echo ✅ Database and Redis reset completed successfully!
echo 🎉 Services are now ready with initial data. You can start the development server with: npm run start:dev

pause 