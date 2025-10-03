import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Breed, PetType } from './entities/breed.entity';
import { PetSize } from '../common/enums/pet-size.enum';

@Injectable()
export class BreedsService {
  constructor(
    @InjectRepository(Breed)
    private breedRepository: Repository<Breed>,
  ) {}

  async getBreeds(petType?: PetType): Promise<Breed[]> {
    const query = this.breedRepository
      .createQueryBuilder('breed')
      .where('breed.isActive = :isActive', { isActive: true })
      .orderBy('breed.name', 'ASC');

    if (petType) {
      query.andWhere('breed.petType = :petType', { petType });
    }

    return query.getMany();
  }

  async getPetTypes(): Promise<{ type: PetType; label: string }[]> {
    return [
      { type: PetType.DOG, label: 'Cachorro' },
      { type: PetType.CAT, label: 'Gato' },
    ];
  }

  async seedBreeds(): Promise<void> {
    const existingBreeds = await this.breedRepository.count();
    
    if (existingBreeds > 0) {
      return; // Já tem dados, não precisa fazer seed
    }

    const dogBreeds = [
      { name: 'Chihuahua', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Yorkshire Terrier', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Poodle Toy', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Maltês', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Pug', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Shih Tzu', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Lhasa Apso', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      { name: 'Jack Russell Terrier', petType: PetType.DOG, defaultSize: PetSize.SMALL },
      
      { name: 'Beagle', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Cocker Spaniel', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Border Collie', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Bulldog Francês', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Bulldog Inglês', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Springer Spaniel', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Corgi', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Australian Cattle Dog', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      { name: 'Poodle Médio', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
      
      { name: 'Labrador', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Golden Retriever', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Pastor Alemão', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Rottweiler', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Husky Siberiano', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Boxer', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Doberman', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Weimaraner', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Poodle Grande', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      
      { name: 'Fila Brasileiro', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Mastiff', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'São Bernardo', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Great Dane', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      { name: 'Pastor do Cáucaso', petType: PetType.DOG, defaultSize: PetSize.LARGE },
      
      { name: 'SRD (Sem Raça Definida)', petType: PetType.DOG, defaultSize: PetSize.MEDIUM },
    ];

    const catBreeds = [
      { name: 'Siamês', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Persa', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Maine Coon', petType: PetType.CAT, defaultSize: PetSize.LARGE },
      { name: 'Ragdoll', petType: PetType.CAT, defaultSize: PetSize.LARGE },
      { name: 'British Shorthair', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Abissínio', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Bengal', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Scottish Fold', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Sphynx', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Russian Blue', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Angora', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Himalaio', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Sagrado da Birmânia', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Oriental', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
      { name: 'Munchkin', petType: PetType.CAT, defaultSize: PetSize.SMALL },
      { name: 'SRD (Sem Raça Definida)', petType: PetType.CAT, defaultSize: PetSize.MEDIUM },
    ];

    const allBreeds = [...dogBreeds, ...catBreeds];

    for (const breedData of allBreeds) {
      const breed = this.breedRepository.create(breedData);
      await this.breedRepository.save(breed);
    }

    console.log(`✅ Seeded ${allBreeds.length} breeds successfully`);
  }
} 