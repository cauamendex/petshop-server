import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { BreedsService } from '../breeds/breeds.service';

async function seedBreeds() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const breedsService = app.get(BreedsService);
  
  try {
    console.log('🌱 Starting breeds seed...');
    await breedsService.seedBreeds();
    console.log('✅ Breeds seed completed successfully!');
  } catch (error) {
    console.error('❌ Error seeding breeds:', error);
  } finally {
    await app.close();
  }
}

seedBreeds(); 