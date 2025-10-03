import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Pet } from './entities/pet.entity';
import { CreatePetDto } from './dto/create-pet.dto';
import { User } from '../users/entities/user.entity';

@Injectable()
export class PetsService {
  constructor(
    @InjectRepository(Pet)
    private petsRepository: Repository<Pet>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  async create(userId: string, createPetDto: CreatePetDto): Promise<Pet> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const pet = this.petsRepository.create({
      ...createPetDto,
      owner: user,
    });

    return this.petsRepository.save(pet);
  }

  async findAll(userId: string): Promise<Pet[]> {
    return this.petsRepository.find({
      where: { owner: { id: userId } },
    });
  }

  async findOne(userId: string, petId: string): Promise<Pet> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    if (!pet) {
      throw new NotFoundException('Pet not found');
    }

    return pet;
  }

  async update(userId: string, petId: string, updatePetDto: CreatePetDto): Promise<Pet> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    if (!pet) {
      throw new NotFoundException('Pet not found');
    }

    Object.assign(pet, updatePetDto);
    return this.petsRepository.save(pet);
  }

  async updatePetImage(userId: string, petId: string, imageUrl: string | null): Promise<Pet> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    if (!pet) {
      throw new NotFoundException('Pet not found');
    }

    // Atualizar apenas o campo photoUrl (converte null para undefined para o TypeORM)
    await this.petsRepository.update(petId, { photoUrl: imageUrl ?? undefined });

    // Retornar pet atualizado
    const updatedPet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    return updatedPet!;
  }

  async remove(userId: string, petId: string): Promise<void> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    if (!pet) {
      throw new NotFoundException('Pet not found');
    }

    await this.petsRepository.remove(pet);
  }
} 