import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { config } from 'dotenv';
import * as bcrypt from 'bcrypt';
import axios from 'axios';

// Import entities
import { User } from '../users/entities/user.entity';
import { Pet, PetType } from '../pets/entities/pet.entity';
import {
  Breed,
  PetType as BreedPetType,
} from '../breeds/entities/breed.entity';
import { Business } from '../businesses/entities/business.entity';
import {
  BusinessOperatingHour,
  DayOfWeek,
} from '../businesses/entities/business-operating-hour.entity';
import { BusinessBreakTime } from '../businesses/entities/business-break-time.entity';
import { Staff } from '../staff/entities/staff.entity';
import { StaffInvite } from '../staff/entities/staff-invite.entity';
import { Address } from '../address/entities/address.entity';
import { Service } from '../services/entities/service.entity';
import { ServicePrice } from '../services/entities/service-price.entity';
import {
  Appointment,
  AppointmentStatus,
  PaymentStatus,
  AppointmentType,
} from '../appointments/entities/appointment.entity';
import { Review } from '../reviews/entities/review.entity';
import { Payment } from '../payments/entities/payment.entity';

// Import enums
import { BusinessType } from '../common/enums/business-type.enum';
import { ServiceCategory } from '../common/enums/service-category.enum';
import { PetSize } from '../common/enums/pet-size.enum';
import {
  PaymentStatus as PaymentEntityStatus,
  PaymentProvider,
  PaymentMethod,
} from '../payments/entities/payment.entity';

config();

const configService = new ConfigService();

// Para produção e staging, desabilitar verificação SSL rigorosa (DigitalOcean usa certificados self-signed)
if (
  process.env.NODE_ENV === 'production' ||
  process.env.NODE_ENV === 'staging'
) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

// Configuração SSL para produção e staging
const isCloudEnvironment =
  process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
const sslConfig = isCloudEnvironment
  ? {
      ssl: {
        rejectUnauthorized: false,
        // Aceita certificados self-signed da DigitalOcean
        checkServerIdentity: () => undefined,
      },
    }
  : {};

// Usar DATABASE_URL se disponível (produção), senão usar variáveis individuais (desenvolvimento)
const databaseConfig = process.env.DATABASE_URL
  ? {
      url: process.env.DATABASE_URL,
      ...sslConfig,
    }
  : {
      host: configService.get('DATABASE_HOST') as string,
      port: configService.get('DATABASE_PORT') as number,
      username: configService.get('DATABASE_USERNAME') as string,
      password: configService.get('DATABASE_PASSWORD') as string,
      database: configService.get('DATABASE_NAME') as string,
      ...sslConfig,
    };

const AppDataSource = new DataSource({
  type: 'postgres',
  ...databaseConfig,
  entities: [
    User,
    Pet,
    Breed,
    Business,
    BusinessOperatingHour,
    BusinessBreakTime,
    Staff,
    StaffInvite,
    Address,
    Service,
    ServicePrice,
    Appointment,
    Review,
    Payment,
  ],
  synchronize: false,
});

// Função para buscar CEP aleatório de Santo André
async function getRandomSantoAndreAddress() {
  const santoAndreCEPs = [
    '09015-000',
    '09020-000',
    '09030-000',
    '09040-000',
    '09050-000',
    '09060-000',
    '09070-000',
    '09080-000',
    '09090-000',
    '09100-000',
    '09110-000',
    '09120-000',
    '09130-000',
    '09140-000',
    '09150-000',
    '09160-000',
    '09170-000',
    '09180-000',
    '09190-000',
    '09200-000',
  ];

  const randomCEP =
    santoAndreCEPs[Math.floor(Math.random() * santoAndreCEPs.length)];

  try {
    const {
      data,
    }: {
      data: {
        logradouro: string;
        bairro: string;
        localidade: string;
        uf: string;
        cep: string;
        erro?: boolean;
      };
    } = await axios.get(`https://viacep.com.br/ws/${randomCEP}/json/`);

    if (data && !data.erro) {
      return {
        street: data?.logradouro || 'Rua das Flores',
        neighborhood: data?.bairro || 'Centro',
        city: data?.localidade || 'Santo André',
        state: data?.uf || 'SP',
        zipCode: data?.cep || randomCEP,
      };
    }
  } catch (error) {
    console.warn(
      'Erro ao buscar CEP, usando endereço padrão:',
      (error as Error).message,
    );
  }

  // Fallback caso a API falhe
  return {
    street: 'Rua das Flores',
    neighborhood: 'Centro',
    city: 'Santo André',
    state: 'SP',
    zipCode: '09015-000',
  };
}

// Função para gerar data aleatória nos últimos 90 dias
function getRandomDateInLast90Days(): Date {
  const now = new Date();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const randomTime =
    ninetyDaysAgo.getTime() +
    Math.random() * (now.getTime() - ninetyDaysAgo.getTime());
  return new Date(randomTime);
}

// Função para verificar se um horário conflita com break times
function isTimeInBreakTime(
  appointmentTime: string,
  appointmentDuration: number,
  breakTimes: BusinessBreakTime[],
  dayOfWeek: DayOfWeek,
): boolean {
  const appointmentStart = parseTimeToMinutes(appointmentTime);
  const appointmentEnd = appointmentStart + appointmentDuration;

  for (const breakTime of breakTimes) {
    if (breakTime.dayOfWeek === dayOfWeek && breakTime.isActive) {
      const breakStart = parseTimeToMinutes(breakTime.startTime);
      const breakEnd = parseTimeToMinutes(breakTime.endTime);

      // Verificar se há sobreposição
      if (
        (appointmentStart >= breakStart && appointmentStart < breakEnd) ||
        (appointmentEnd > breakStart && appointmentEnd <= breakEnd) ||
        (appointmentStart <= breakStart && appointmentEnd >= breakEnd)
      ) {
        return true; // Há conflito
      }
    }
  }

  return false; // Não há conflito
}

// Função para converter horário string para minutos
function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

// Função para gerar horário aleatório de trabalho evitando break times
function getRandomBusinessHourAvoidingBreaks(
  breakTimes: BusinessBreakTime[],
  dayOfWeek: DayOfWeek,
  duration: number,
): string {
  const possibleHours = ['08', '09', '10', '11', '14', '15', '16', '17']; // Evitando horário de almoço padrão
  const possibleMinutes = ['00', '30'];

  let attempts = 0;
  const maxAttempts = 20;

  while (attempts < maxAttempts) {
    const hour =
      possibleHours[Math.floor(Math.random() * possibleHours.length)];
    const minute =
      possibleMinutes[Math.floor(Math.random() * possibleMinutes.length)];
    const timeStr = `${hour}:${minute}`;

    if (!isTimeInBreakTime(timeStr, duration, breakTimes, dayOfWeek)) {
      return timeStr;
    }

    attempts++;
  }

  // Se não conseguir encontrar um horário livre, retornar um horário seguro
  return '15:00'; // Horário da tarde, geralmente livre
}

// Função para gerar código de 4 dígitos
function generateCode(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

async function seedUsers() {
  const userRepository = AppDataSource.getRepository(User);
  const addressRepository = AppDataSource.getRepository(Address);

  const usersData = [
    {
      name: 'Ana Silva',
      email: 'ana.silva@email.com',
      phone: '(11) 99999-0001',
    },
    {
      name: 'Carlos Oliveira',
      email: 'carlos.oliveira@email.com',
      phone: '(11) 99999-0002',
    },
    {
      name: 'Maria Santos',
      email: 'maria.santos@email.com',
      phone: '(11) 99999-0003',
    },
    {
      name: 'João Pedro',
      email: 'joao.pedro@email.com',
      phone: '(11) 99999-0004',
    },
    {
      name: 'Fernanda Costa',
      email: 'fernanda.costa@email.com',
      phone: '(11) 99999-0005',
    },
    {
      name: 'Roberto Lima',
      email: 'roberto.lima@email.com',
      phone: '(11) 99999-0006',
    },
    {
      name: 'Juliana Souza',
      email: 'juliana.souza@email.com',
      phone: '(11) 99999-0007',
    },
    {
      name: 'Pedro Almeida',
      email: 'pedro.almeida@email.com',
      phone: '(11) 99999-0008',
    },
    {
      name: 'Camila Rodrigues',
      email: 'camila.rodrigues@email.com',
      phone: '(11) 99999-0009',
    },
    {
      name: 'Lucas Ferreira',
      email: 'lucas.ferreira@email.com',
      phone: '(11) 99999-0010',
    },
    {
      name: 'Beatriz Martins',
      email: 'beatriz.martins@email.com',
      phone: '(11) 99999-0011',
    },
    {
      name: 'Rafael Barbosa',
      email: 'rafael.barbosa@email.com',
      phone: '(11) 99999-0012',
    },
    {
      name: 'Amanda Pereira',
      email: 'amanda.pereira@email.com',
      phone: '(11) 99999-0013',
    },
    {
      name: 'Diego Carvalho',
      email: 'diego.carvalho@email.com',
      phone: '(11) 99999-0014',
    },
    {
      name: 'Larissa Gomes',
      email: 'larissa.gomes@email.com',
      phone: '(11) 99999-0015',
    },
  ];

  const createdUsers: User[] = [];
  const seedPassword = process.env.SEED_PASSWORD || 'dev123456';
  const hashedPassword = await bcrypt.hash(seedPassword, 10);

  for (const userData of usersData) {
    console.log(`Criando usuário: ${userData.name}`);

    // Criar usuário
    const user = userRepository.create({
      name: userData.name,
      email: userData.email,
      password: hashedPassword,
      isEmailVerified: true,
      phone: userData.phone,
    });

    const savedUser = await userRepository.save(user);

    // Criar endereço para o usuário
    const addressData = await getRandomSantoAndreAddress();
    const address = addressRepository.create({
      name: 'Casa',
      street: addressData.street,
      number: Math.floor(Math.random() * 2000 + 1).toString(),
      complement:
        Math.random() > 0.7
          ? `Apto ${Math.floor(Math.random() * 100 + 1)}`
          : undefined,
      neighborhood: addressData.neighborhood,
      city: addressData.city,
      state: addressData.state,
      zipCode: addressData.zipCode,
      isPrimary: true,
      latitude: -23.6532 + (Math.random() - 0.5) * 0.2,
      longitude: -46.5308 + (Math.random() - 0.5) * 0.2,
      user: savedUser,
    });

    await addressRepository.save(address);
    createdUsers.push(savedUser);
  }

  console.log(`✅ Criados ${createdUsers.length} usuários`);
  return createdUsers;
}

async function seedBreeds() {
  const breedRepository = AppDataSource.getRepository(Breed);

  // Dog breeds with appropriate sizes
  const dogBreeds = [
    {
      name: 'Chihuahua',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.SMALL,
    },
    {
      name: 'Yorkshire Terrier',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.SMALL,
    },
    { name: 'Maltês', petType: BreedPetType.DOG, defaultSize: PetSize.SMALL },
    { name: 'Pinscher', petType: BreedPetType.DOG, defaultSize: PetSize.SMALL },
    { name: 'Shih Tzu', petType: BreedPetType.DOG, defaultSize: PetSize.SMALL },
    {
      name: 'Lhasa Apso',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.SMALL,
    },
    { name: 'Pug', petType: BreedPetType.DOG, defaultSize: PetSize.SMALL },
    {
      name: 'Dachshund',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.SMALL,
    },

    { name: 'Beagle', petType: BreedPetType.DOG, defaultSize: PetSize.MEDIUM },
    {
      name: 'Cocker Spaniel',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Border Collie',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Bulldog Francês',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Bulldog Inglês',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    { name: 'Poodle', petType: BreedPetType.DOG, defaultSize: PetSize.MEDIUM },
    {
      name: 'Labrador Retriever',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Golden Retriever',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Pastor Alemão',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Schnauzer',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Basset Hound',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },

    {
      name: 'Rottweiler',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.LARGE,
    },
    { name: 'Pitbull', petType: BreedPetType.DOG, defaultSize: PetSize.LARGE },
    {
      name: 'Husky Siberiano',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.LARGE,
    },
    { name: 'Boxer', petType: BreedPetType.DOG, defaultSize: PetSize.LARGE },
    { name: 'Doberman', petType: BreedPetType.DOG, defaultSize: PetSize.LARGE },
    {
      name: 'Weimaraner',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.LARGE,
    },
    {
      name: 'Poodle Grande',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.LARGE,
    },

    {
      name: 'SRD (Sem Raça Definida)',
      petType: BreedPetType.DOG,
      defaultSize: PetSize.MEDIUM,
    },
  ];

  // Cat breeds
  const catBreeds = [
    { name: 'Munchkin', petType: BreedPetType.CAT, defaultSize: PetSize.SMALL },

    { name: 'Siamês', petType: BreedPetType.CAT, defaultSize: PetSize.MEDIUM },
    { name: 'Persa', petType: BreedPetType.CAT, defaultSize: PetSize.MEDIUM },
    {
      name: 'British Shorthair',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Abissínio',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    { name: 'Bengal', petType: BreedPetType.CAT, defaultSize: PetSize.MEDIUM },
    {
      name: 'Scottish Fold',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    { name: 'Sphynx', petType: BreedPetType.CAT, defaultSize: PetSize.MEDIUM },
    {
      name: 'Russian Blue',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    { name: 'Angora', petType: BreedPetType.CAT, defaultSize: PetSize.MEDIUM },
    {
      name: 'Himalaio',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Sagrado da Birmânia',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
    {
      name: 'Oriental',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },

    {
      name: 'Maine Coon',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.LARGE,
    },
    { name: 'Ragdoll', petType: BreedPetType.CAT, defaultSize: PetSize.LARGE },

    {
      name: 'SRD (Sem Raça Definida)',
      petType: BreedPetType.CAT,
      defaultSize: PetSize.MEDIUM,
    },
  ];

  const allBreeds = [...dogBreeds, ...catBreeds];

  for (const breedData of allBreeds) {
    const breed = breedRepository.create({
      name: breedData.name,
      petType: breedData.petType,
      defaultSize: breedData.defaultSize,
      isActive: true,
    });
    await breedRepository.save(breed);
  }

  console.log(`✅ Criadas ${allBreeds.length} raças`);
  return allBreeds;
}

async function seedPets(users: User[]) {
  const petRepository = AppDataSource.getRepository(Pet);

  const dogBreeds = [
    'Labrador',
    'Golden Retriever',
    'Bulldog Francês',
    'Poodle',
    'Pastor Alemão',
    'Beagle',
    'Rottweiler',
    'Shih Tzu',
    'Border Collie',
    'Husky Siberiano',
  ];
  const catBreeds = [
    'Persa',
    'Siamês',
    'Maine Coon',
    'Ragdoll',
    'British Shorthair',
    'Sphynx',
    'Bengal',
    'Abissínio',
  ];
  const dogNames = [
    'Buddy',
    'Max',
    'Bella',
    'Luna',
    'Charlie',
    'Lucy',
    'Cooper',
    'Daisy',
    'Rocky',
    'Molly',
    'Zeus',
    'Lola',
    'Duke',
    'Sophie',
    'Bear',
  ];
  const catNames = [
    'Whiskers',
    'Shadow',
    'Mittens',
    'Tiger',
    'Smokey',
    'Princess',
    'Felix',
    'Chloe',
    'Simba',
    'Nala',
    'Oliver',
    'Coco',
  ];

  const createdPets: Pet[] = [];

  for (const user of users) {
    // Cada usuário tem 1-3 pets
    const numberOfPets = Math.floor(Math.random() * 3) + 1;

    for (let i = 0; i < numberOfPets; i++) {
      const petType = Math.random() > 0.3 ? PetType.DOG : PetType.CAT;
      const names = petType === PetType.DOG ? dogNames : catNames;
      const breeds = petType === PetType.DOG ? dogBreeds : catBreeds;

      const pet = petRepository.create({
        name: names[Math.floor(Math.random() * names.length)],
        type: petType,
        size: Object.values(PetSize)[
          Math.floor(Math.random() * Object.values(PetSize).length)
        ],
        breed: breeds[Math.floor(Math.random() * breeds.length)],
        birthDate: new Date(
          Date.now() - Math.random() * 10 * 365 * 24 * 60 * 60 * 1000,
        ), // Até 10 anos
        weight:
          petType === PetType.DOG
            ? Math.floor(Math.random() * 40 + 5)
            : Math.floor(Math.random() * 8 + 2),
        description: `Um ${petType === PetType.DOG ? 'cachorro' : 'gato'} muito carinhoso e brincalhão.`,
        owner: user,
      });

      const savedPet = await petRepository.save(pet);
      createdPets.push(savedPet);
    }
  }

  console.log(`✅ Criados ${createdPets.length} pets`);
  return createdPets;
}

async function seedBusinesses() {
  const businessRepository = AppDataSource.getRepository(Business);
  const addressRepository = AppDataSource.getRepository(Address);

  // Definir estabelecimentos para cada categoria
  const businessesData = [
    {
      name: 'Pet Paradise',
      ownerName: 'Ana Pereira',
      description: 'Petshop completo com serviços de higiene e beleza pet',
      type: BusinessType.PETSHOP,
      email: 'contato@petparadise.com.br',
      phone: '(11) 9999-1111',
      categories: [
        ServiceCategory.BANHO,
        ServiceCategory.TOSA,
        ServiceCategory.BANHO_TOSA,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Clínica Veterinária Vida Animal',
      ownerName: 'Dr. Carlos Mendes',
      description: 'Clínica veterinária com profissionais especializados',
      type: BusinessType.VETERINARIA,
      email: 'contato@vidaanimal.com.br',
      phone: '(11) 9999-2222',
      categories: [
        ServiceCategory.CONSULTAS,
        ServiceCategory.EXAMES,
        ServiceCategory.VACINAÇÃO,
        ServiceCategory.CIRURGIA,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Hotel Pet Sonhos',
      ownerName: 'Maria Fernanda',
      description: 'Hotel para pets com conforto e segurança',
      type: BusinessType.HOTEL,
      email: 'contato@hotelsonhos.com.br',
      phone: '(11) 9999-3333',
      categories: [
        ServiceCategory.HOTELARIA,
        ServiceCategory.BANHO,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Passeios Pet Feliz',
      ownerName: 'João Silva',
      description: 'Serviços de passeio e transporte para pets',
      type: BusinessType.ADESTRAMENTO,
      email: 'contato@petfeliz.com.br',
      phone: '(11) 9999-4444',
      categories: [
        ServiceCategory.PASSEIO,
        ServiceCategory.ADESTRAMENTO,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Spa Pet Relax',
      ownerName: 'Fernanda Costa',
      description: 'Spa especializado em bem-estar animal',
      type: BusinessType.CRECHE,
      email: 'contato@petrelax.com.br',
      phone: '(11) 9999-5555',
      categories: [
        ServiceCategory.CRECHE,
        ServiceCategory.BANHO,
        ServiceCategory.TOSA,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Centro Veterinário ABC',
      ownerName: 'Dra. Patricia Alves',
      description: 'Centro veterinário completo com especialidades',
      type: BusinessType.VETERINARIA,
      email: 'contato@vetabc.com.br',
      phone: '(11) 9999-6666',
      categories: [
        ServiceCategory.CONSULTAS,
        ServiceCategory.EXAMES,
        ServiceCategory.CIRURGIA,
        ServiceCategory.VACINAÇÃO,
        ServiceCategory.TAXI_PET,
      ],
    },
    {
      name: 'Pet Care Novo',
      ownerName: 'Lucas Andrade',
      description: 'Novo estabelecimento especializado em cuidados pet',
      type: BusinessType.PETSHOP,
      email: 'contato@petcarenovo.com.br',
      phone: '(11) 9999-7777',
      categories: [
        ServiceCategory.BANHO,
        ServiceCategory.TOSA,
        ServiceCategory.BANHO_TOSA,
        ServiceCategory.TAXI_PET,
      ],
    },
  ];

  const createdBusinesses: Array<{
    business: Business;
    categories: ServiceCategory[];
  }> = [];

  for (const businessData of businessesData) {
    console.log(`Criando estabelecimento: ${businessData.name}`);

    // Buscar endereço real
    const addressData = await getRandomSantoAndreAddress();
    const address = addressRepository.create({
      name: businessData.name,
      street: addressData.street,
      number: Math.floor(Math.random() * 2000 + 1).toString(),
      neighborhood: addressData.neighborhood,
      city: addressData.city,
      state: addressData.state,
      zipCode: addressData.zipCode,
      isPrimary: true,
      latitude: -23.6532 + (Math.random() - 0.5) * 0.4,
      longitude: -46.5308 + (Math.random() - 0.5) * 0.4,
    });

    const savedAddress = await addressRepository.save(address);

    // Criar negócio
    const seedPassword = process.env.SEED_PASSWORD || 'dev123456';
    const hashedPassword = await bcrypt.hash(seedPassword, 10);
    const business = businessRepository.create({
      name: businessData.name,
      ownerName: businessData.ownerName,
      description: businessData.description,
      type: businessData.type,
      email: businessData.email,
      password: hashedPassword,
      phone: businessData.phone,
      isActive: true,
      isEmailVerified: true,
      address: savedAddress,
    });

    const savedBusiness = await businessRepository.save(business);
    createdBusinesses.push({
      business: savedBusiness,
      categories: businessData.categories,
    });
  }

  console.log(`✅ Criados ${createdBusinesses.length} estabelecimentos`);
  return createdBusinesses;
}

async function seedOpeningHours(
  businesses: Array<{ business: Business; categories: ServiceCategory[] }>,
) {
  const operatingHourRepository = AppDataSource.getRepository(
    BusinessOperatingHour,
  );

  // Diferentes padrões de horário
  const hourPatterns = [
    // Padrão 1: Comercial tradicional
    {
      [DayOfWeek.MONDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
      [DayOfWeek.TUESDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
      [DayOfWeek.WEDNESDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
      [DayOfWeek.THURSDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
      [DayOfWeek.FRIDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
      [DayOfWeek.SATURDAY]: {
        openTime: '08:00',
        closeTime: '16:00',
        isOpen: true,
      },
      [DayOfWeek.SUNDAY]: {
        openTime: '09:00',
        closeTime: '13:00',
        isOpen: true,
      },
    },
    // Padrão 2: Veterinária
    {
      [DayOfWeek.MONDAY]: {
        openTime: '07:00',
        closeTime: '19:00',
        isOpen: true,
      },
      [DayOfWeek.TUESDAY]: {
        openTime: '07:00',
        closeTime: '19:00',
        isOpen: true,
      },
      [DayOfWeek.WEDNESDAY]: {
        openTime: '07:00',
        closeTime: '19:00',
        isOpen: true,
      },
      [DayOfWeek.THURSDAY]: {
        openTime: '07:00',
        closeTime: '19:00',
        isOpen: true,
      },
      [DayOfWeek.FRIDAY]: {
        openTime: '07:00',
        closeTime: '19:00',
        isOpen: true,
      },
      [DayOfWeek.SATURDAY]: {
        openTime: '08:00',
        closeTime: '17:00',
        isOpen: true,
      },
      [DayOfWeek.SUNDAY]: {
        openTime: '08:00',
        closeTime: '12:00',
        isOpen: true,
      },
    },
    // Padrão 3: Hotel/Spa (24h alguns dias)
    {
      [DayOfWeek.MONDAY]: {
        openTime: '06:00',
        closeTime: '22:00',
        isOpen: true,
      },
      [DayOfWeek.TUESDAY]: {
        openTime: '06:00',
        closeTime: '22:00',
        isOpen: true,
      },
      [DayOfWeek.WEDNESDAY]: {
        openTime: '06:00',
        closeTime: '22:00',
        isOpen: true,
      },
      [DayOfWeek.THURSDAY]: {
        openTime: '06:00',
        closeTime: '22:00',
        isOpen: true,
      },
      [DayOfWeek.FRIDAY]: {
        openTime: '06:00',
        closeTime: '22:00',
        isOpen: true,
      },
      [DayOfWeek.SATURDAY]: {
        openTime: '06:00',
        closeTime: '20:00',
        isOpen: true,
      },
      [DayOfWeek.SUNDAY]: {
        openTime: '08:00',
        closeTime: '18:00',
        isOpen: true,
      },
    },
  ];

  for (let i = 0; i < businesses.length; i++) {
    const { business } = businesses[i];
    const pattern = hourPatterns[i % hourPatterns.length];

    for (const [dayOfWeek, hours] of Object.entries(pattern)) {
      const operatingHour = operatingHourRepository.create({
        dayOfWeek: dayOfWeek as DayOfWeek,
        openTime: hours.openTime,
        closeTime: hours.closeTime,
        isOpen: hours.isOpen,
        business: business,
        businessId: business.id,
      });
      await operatingHourRepository.save(operatingHour);
    }
  }

  console.log(
    `✅ Criados horários de funcionamento para ${businesses.length} estabelecimentos`,
  );
}

async function seedBreakTimes(
  businesses: Array<{ business: Business; categories: ServiceCategory[] }>,
) {
  const breakTimeRepository = AppDataSource.getRepository(BusinessBreakTime);

  // Padrões de horários de pausa realistas
  const breakTimePatterns = [
    // Padrão 1: Almoço tradicional
    {
      [DayOfWeek.MONDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
      [DayOfWeek.TUESDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
      [DayOfWeek.WEDNESDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
      [DayOfWeek.THURSDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
      [DayOfWeek.FRIDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
      [DayOfWeek.SATURDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Horário de almoço',
      },
    },
    // Padrão 2: Pausa estendida
    {
      [DayOfWeek.MONDAY]: {
        startTime: '12:00',
        endTime: '14:00',
        description: 'Pausa para almoço e descanso',
      },
      [DayOfWeek.TUESDAY]: {
        startTime: '12:00',
        endTime: '14:00',
        description: 'Pausa para almoço e descanso',
      },
      [DayOfWeek.WEDNESDAY]: {
        startTime: '12:00',
        endTime: '14:00',
        description: 'Pausa para almoço e descanso',
      },
      [DayOfWeek.THURSDAY]: {
        startTime: '12:00',
        endTime: '14:00',
        description: 'Pausa para almoço e descanso',
      },
      [DayOfWeek.FRIDAY]: {
        startTime: '12:00',
        endTime: '14:00',
        description: 'Pausa para almoço e descanso',
      },
      [DayOfWeek.SATURDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Pausa para almoço',
      },
    },
    // Padrão 3: Horário flexível
    {
      [DayOfWeek.MONDAY]: {
        startTime: '11:30',
        endTime: '12:30',
        description: 'Pausa para almoço',
      },
      [DayOfWeek.TUESDAY]: {
        startTime: '11:30',
        endTime: '12:30',
        description: 'Pausa para almoço',
      },
      [DayOfWeek.WEDNESDAY]: {
        startTime: '11:30',
        endTime: '12:30',
        description: 'Pausa para almoço',
      },
      [DayOfWeek.THURSDAY]: {
        startTime: '11:30',
        endTime: '12:30',
        description: 'Pausa para almoço',
      },
      [DayOfWeek.FRIDAY]: {
        startTime: '11:30',
        endTime: '12:30',
        description: 'Pausa para almoço',
      },
      [DayOfWeek.SATURDAY]: {
        startTime: '12:00',
        endTime: '13:00',
        description: 'Pausa para almoço',
      },
    },
    // Padrão 4: Sem pausa no domingo
    {
      [DayOfWeek.MONDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Intervalo para almoço',
      },
      [DayOfWeek.TUESDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Intervalo para almoço',
      },
      [DayOfWeek.WEDNESDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Intervalo para almoço',
      },
      [DayOfWeek.THURSDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Intervalo para almoço',
      },
      [DayOfWeek.FRIDAY]: {
        startTime: '12:30',
        endTime: '13:30',
        description: 'Intervalo para almoço',
      },
      [DayOfWeek.SATURDAY]: {
        startTime: '13:00',
        endTime: '14:00',
        description: 'Intervalo para almoço',
      },
    },
  ];

  let totalBreakTimesCreated = 0;

  for (let i = 0; i < businesses.length; i++) {
    const { business } = businesses[i];
    const pattern = breakTimePatterns[i % breakTimePatterns.length];

    for (const [dayOfWeek, breakTime] of Object.entries(pattern)) {
      const businessBreakTime = breakTimeRepository.create({
        dayOfWeek: dayOfWeek as DayOfWeek,
        startTime: breakTime.startTime,
        endTime: breakTime.endTime,
        description: breakTime.description,
        isActive: true,
        business: business,
        businessId: business.id,
      });
      await breakTimeRepository.save(businessBreakTime);
      totalBreakTimesCreated++;
    }
  }

  console.log(
    `✅ Criados ${totalBreakTimesCreated} horários de pausa para ${businesses.length} estabelecimentos`,
  );
}

async function seedServices(
  businesses: Array<{ business: Business; categories: ServiceCategory[] }>,
) {
  const serviceRepository = AppDataSource.getRepository(Service);
  const servicePriceRepository = AppDataSource.getRepository(ServicePrice);

  // Serviços detalhados para cada categoria (incluindo obrigatório TAXI_PET)
  const servicesData = {
    [ServiceCategory.BANHO]: [
      {
        name: 'Banho Simples',
        description: 'Banho com shampoo neutro e secagem',
        durationMinutes: 60,
        prices: {
          [PetSize.SMALL]: 25.0,
          [PetSize.MEDIUM]: 35.0,
          [PetSize.LARGE]: 50.0,
        },
      },
      {
        name: 'Banho Medicinal',
        description: 'Banho com shampoo especial para problemas de pele',
        durationMinutes: 75,
        prices: {
          [PetSize.SMALL]: 35.0,
          [PetSize.MEDIUM]: 45.0,
          [PetSize.LARGE]: 65.0,
        },
      },
      {
        name: 'Banho Premium',
        description: 'Banho com produtos premium e condicionador',
        durationMinutes: 90,
        prices: {
          [PetSize.SMALL]: 45.0,
          [PetSize.MEDIUM]: 60.0,
          [PetSize.LARGE]: 80.0,
        },
      },
    ],
    [ServiceCategory.TOSA]: [
      {
        name: 'Tosa Higiênica',
        description: 'Tosa nas áreas íntimas e patas',
        durationMinutes: 45,
        prices: {
          [PetSize.SMALL]: 30.0,
          [PetSize.MEDIUM]: 40.0,
          [PetSize.LARGE]: 55.0,
        },
      },
      {
        name: 'Tosa Completa',
        description: 'Tosa completa com banho e corte de unha',
        durationMinutes: 120,
        prices: {
          [PetSize.SMALL]: 60.0,
          [PetSize.MEDIUM]: 80.0,
          [PetSize.LARGE]: 120.0,
        },
      },
      {
        name: 'Tosa Bebê',
        description: 'Tosa especial estilo bebê',
        durationMinutes: 90,
        prices: {
          [PetSize.SMALL]: 50.0,
          [PetSize.MEDIUM]: 70.0,
          [PetSize.LARGE]: 100.0,
        },
      },
    ],
    [ServiceCategory.CONSULTAS]: [
      {
        name: 'Consulta Geral',
        description: 'Consulta veterinária geral',
        durationMinutes: 30,
        prices: {
          [PetSize.SMALL]: 80.0,
          [PetSize.MEDIUM]: 80.0,
          [PetSize.LARGE]: 80.0,
        },
      },
      {
        name: 'Consulta Especializada',
        description: 'Consulta com veterinário especialista',
        durationMinutes: 45,
        prices: {
          [PetSize.SMALL]: 150.0,
          [PetSize.MEDIUM]: 150.0,
          [PetSize.LARGE]: 150.0,
        },
      },
      {
        name: 'Check-up Completo',
        description: 'Avaliação completa de saúde',
        durationMinutes: 60,
        prices: {
          [PetSize.SMALL]: 200.0,
          [PetSize.MEDIUM]: 220.0,
          [PetSize.LARGE]: 250.0,
        },
      },
    ],
    [ServiceCategory.EXAMES]: [
      {
        name: 'Hemograma Completo',
        description: 'Exame de sangue completo',
        durationMinutes: 15,
        prices: {
          [PetSize.SMALL]: 120.0,
          [PetSize.MEDIUM]: 120.0,
          [PetSize.LARGE]: 120.0,
        },
      },
      {
        name: 'Ultrassom',
        description: 'Exame de ultrassom',
        durationMinutes: 30,
        prices: {
          [PetSize.SMALL]: 200.0,
          [PetSize.MEDIUM]: 200.0,
          [PetSize.LARGE]: 220.0,
        },
      },
      {
        name: 'Raio-X',
        description: 'Exame radiológico',
        durationMinutes: 20,
        prices: {
          [PetSize.SMALL]: 150.0,
          [PetSize.MEDIUM]: 170.0,
          [PetSize.LARGE]: 200.0,
        },
      },
    ],
    [ServiceCategory.VACINAÇÃO]: [
      {
        name: 'Vacina Múltipla V8',
        description: 'Vacina contra múltiplas doenças',
        durationMinutes: 15,
        prices: {
          [PetSize.SMALL]: 60.0,
          [PetSize.MEDIUM]: 60.0,
          [PetSize.LARGE]: 60.0,
        },
      },
      {
        name: 'Vacina Antirrábica',
        description: 'Vacina contra raiva',
        durationMinutes: 15,
        prices: {
          [PetSize.SMALL]: 40.0,
          [PetSize.MEDIUM]: 40.0,
          [PetSize.LARGE]: 40.0,
        },
      },
      {
        name: 'Vacina Gripe Canina',
        description: 'Vacina contra gripe canina',
        durationMinutes: 15,
        prices: {
          [PetSize.SMALL]: 50.0,
          [PetSize.MEDIUM]: 50.0,
          [PetSize.LARGE]: 50.0,
        },
      },
    ],
    [ServiceCategory.CIRURGIA]: [
      {
        name: 'Castração',
        description: 'Cirurgia de castração',
        durationMinutes: 120,
        prices: {
          [PetSize.SMALL]: 300.0,
          [PetSize.MEDIUM]: 400.0,
          [PetSize.LARGE]: 500.0,
        },
      },
      {
        name: 'Cirurgia Geral',
        description: 'Cirurgias diversas',
        durationMinutes: 180,
        prices: {
          [PetSize.SMALL]: 800.0,
          [PetSize.MEDIUM]: 1000.0,
          [PetSize.LARGE]: 1200.0,
        },
      },
      {
        name: 'Limpeza Dentária',
        description: 'Limpeza e tratamento dentário',
        durationMinutes: 90,
        prices: {
          [PetSize.SMALL]: 250.0,
          [PetSize.MEDIUM]: 300.0,
          [PetSize.LARGE]: 350.0,
        },
      },
    ],
    [ServiceCategory.HOTELARIA]: [
      {
        name: 'Hospedagem Diária',
        description: 'Hospedagem por dia',
        durationMinutes: 1440,
        prices: {
          [PetSize.SMALL]: 80.0,
          [PetSize.MEDIUM]: 100.0,
          [PetSize.LARGE]: 120.0,
        },
      },
      {
        name: 'Day Care',
        description: 'Cuidados durante o dia',
        durationMinutes: 480,
        prices: {
          [PetSize.SMALL]: 40.0,
          [PetSize.MEDIUM]: 50.0,
          [PetSize.LARGE]: 60.0,
        },
      },
      {
        name: 'Hospedagem Premium',
        description: 'Hospedagem com serviços extras',
        durationMinutes: 1440,
        prices: {
          [PetSize.SMALL]: 120.0,
          [PetSize.MEDIUM]: 150.0,
          [PetSize.LARGE]: 180.0,
        },
      },
    ],
    [ServiceCategory.PASSEIO]: [
      {
        name: 'Passeio Curto',
        description: 'Passeio de 30 minutos',
        durationMinutes: 30,
        prices: {
          [PetSize.SMALL]: 25.0,
          [PetSize.MEDIUM]: 30.0,
          [PetSize.LARGE]: 35.0,
        },
      },
      {
        name: 'Passeio Longo',
        description: 'Passeio de 1 hora',
        durationMinutes: 60,
        prices: {
          [PetSize.SMALL]: 40.0,
          [PetSize.MEDIUM]: 50.0,
          [PetSize.LARGE]: 60.0,
        },
      },
      {
        name: 'Passeio no Parque',
        description: 'Passeio especial no parque',
        durationMinutes: 90,
        prices: {
          [PetSize.SMALL]: 60.0,
          [PetSize.MEDIUM]: 75.0,
          [PetSize.LARGE]: 90.0,
        },
      },
    ],
    [ServiceCategory.TAXI_PET]: [
      {
        name: 'Transporte Pet',
        description: 'Serviço de transporte seguro para pets',
        durationMinutes: 30,
        prices: {
          [PetSize.SMALL]: 30.0,
          [PetSize.MEDIUM]: 35.0,
          [PetSize.LARGE]: 45.0,
        },
        maxDistance: 15,
      },
    ],
    [ServiceCategory.BANHO_TOSA]: [
      {
        name: 'Banho e Tosa Completo',
        description: 'Serviço completo de banho e tosa',
        durationMinutes: 120,
        prices: {
          [PetSize.SMALL]: 70.0,
          [PetSize.MEDIUM]: 90.0,
          [PetSize.LARGE]: 130.0,
        },
      },
      {
        name: 'Banho e Tosa Premium',
        description: 'Banho e tosa com produtos premium',
        durationMinutes: 150,
        prices: {
          [PetSize.SMALL]: 90.0,
          [PetSize.MEDIUM]: 120.0,
          [PetSize.LARGE]: 160.0,
        },
      },
    ],
    [ServiceCategory.ADESTRAMENTO]: [
      {
        name: 'Aula de Adestramento',
        description: 'Aula individual de adestramento',
        durationMinutes: 60,
        prices: {
          [PetSize.SMALL]: 80.0,
          [PetSize.MEDIUM]: 80.0,
          [PetSize.LARGE]: 80.0,
        },
      },
      {
        name: 'Pacote Adestramento',
        description: 'Pacote com 4 aulas de adestramento',
        durationMinutes: 240,
        prices: {
          [PetSize.SMALL]: 300.0,
          [PetSize.MEDIUM]: 300.0,
          [PetSize.LARGE]: 300.0,
        },
      },
    ],
    [ServiceCategory.CRECHE]: [
      {
        name: 'Day Care',
        description: 'Cuidados durante o dia',
        durationMinutes: 480,
        prices: {
          [PetSize.SMALL]: 60.0,
          [PetSize.MEDIUM]: 80.0,
          [PetSize.LARGE]: 100.0,
        },
      },
      {
        name: 'Creche Semanal',
        description: 'Cuidados durante a semana',
        durationMinutes: 2400,
        prices: {
          [PetSize.SMALL]: 250.0,
          [PetSize.MEDIUM]: 300.0,
          [PetSize.LARGE]: 400.0,
        },
      },
    ],
  } as const;

  let totalServicesCreated = 0;
  const allServices: Service[] = [];

  for (const { business, categories } of businesses) {
    console.log(`Criando serviços para: ${business.name}`);

    for (const category of categories) {
      const categoryServices: Service[] = servicesData[category] || [];

      for (const serviceData of categoryServices) {
        const service = serviceRepository.create({
          name: serviceData.name,
          description: serviceData.description,
          category: category,
          durationMinutes: serviceData.durationMinutes,
          maxDistance: serviceData.maxDistance,
          isActive: true,
          business: business,
          businessId: business.id,
        });

        const savedService = await serviceRepository.save(service);
        allServices.push(savedService);
        totalServicesCreated++;

        // Criar preços para cada porte
        for (const size of Object.values(PetSize)) {
          const price = serviceData.prices[size];
          if (price) {
            const servicePrice = servicePriceRepository.create({
              petSize: size,
              price: price,
              service: savedService,
              serviceId: savedService.id,
            });
            await servicePriceRepository.save(servicePrice);
          }
        }
      }
    }
  }

  console.log(
    `✅ Criados ${totalServicesCreated} serviços (todos incluem TAXI_PET)`,
  );
  return allServices;
}

async function seedAppointments(
  businesses: Array<{ business: Business; categories: ServiceCategory[] }>,
  users: User[],
  pets: Pet[],
  services: Service[],
) {
  const appointmentRepository = AppDataSource.getRepository(Appointment);
  const breakTimeRepository = AppDataSource.getRepository(BusinessBreakTime);

  const createdAppointments: Appointment[] = [];
  const appointmentsToCreate = 500; // Número de agendamentos históricos (aumentado para mais reviews)

  for (let i = 0; i < appointmentsToCreate; i++) {
    const randomUser = users[Math.floor(Math.random() * users.length)];
    const userPets = pets.filter((pet) => pet.owner.id === randomUser.id);
    const randomBusiness =
      businesses[Math.floor(Math.random() * businesses.length)];
    const businessServices = services.filter(
      (service) => service.businessId === randomBusiness.business.id,
    );

    if (userPets.length === 0 || businessServices.length === 0) continue;

    // Buscar break times do negócio
    const businessBreakTimes = await breakTimeRepository.find({
      where: { businessId: randomBusiness.business.id, isActive: true },
    });

    // Selecionar 1-2 pets do usuário
    const selectedPets = [
      userPets[Math.floor(Math.random() * userPets.length)],
    ];
    if (Math.random() > 0.7 && userPets.length > 1) {
      const secondPet = userPets.find((pet) => pet.id !== selectedPets[0].id);
      if (secondPet) selectedPets.push(secondPet);
    }

    // Selecionar 1-2 serviços do estabelecimento
    const selectedServices = [
      businessServices[Math.floor(Math.random() * businessServices.length)],
    ];
    if (Math.random() > 0.6 && businessServices.length > 1) {
      const secondService = businessServices.find(
        (service) => service.id !== selectedServices[0].id,
      );
      if (secondService) selectedServices.push(secondService);
    }

    const appointmentDate = getRandomDateInLast90Days();

    // Calcular duração total
    const totalDuration = selectedServices.reduce(
      (sum, service) => sum + service.durationMinutes,
      0,
    );

    // Obter dia da semana do agendamento
    const dayOfWeek = getDayOfWeekFromDate(appointmentDate);

    // Gerar horário evitando break times
    const appointmentTime = getRandomBusinessHourAvoidingBreaks(
      businessBreakTimes,
      dayOfWeek,
      totalDuration,
    );

    // Calcular valor total
    let totalAmount = 0;

    // Calcular valor baseado nos pets e serviços
    for (const service of selectedServices) {
      for (const pet of selectedPets) {
        // Buscar preço do serviço para o porte do pet
        const servicePrice = await AppDataSource.getRepository(
          ServicePrice,
        ).findOne({
          where: { serviceId: service.id, petSize: pet.size },
        });
        if (servicePrice) {
          totalAmount += servicePrice.price;
        }
      }
    }

    // Determinar status (95% concluído, 5% cancelado)
    const isCompleted = Math.random() < 0.95;
    const status = isCompleted
      ? AppointmentStatus.COMPLETED
      : AppointmentStatus.CANCELLED;
    const paymentStatus = isCompleted
      ? PaymentStatus.PAID
      : PaymentStatus.REFUNDED;

    // Verificar se algum serviço é TAXI_PET
    const requiresTransport = selectedServices.some(
      (service) => service.category === ServiceCategory.TAXI_PET,
    );

    const appointment = appointmentRepository.create({
      appointmentDate: appointmentDate,
      appointmentTime: appointmentTime,
      durationMinutes: totalDuration,
      type: AppointmentType.CLIENT_REQUEST,
      status: status,
      paymentStatus: paymentStatus,
      totalAmount: totalAmount,
      notes: Math.random() > 0.7 ? 'Pet muito dócil e carinhoso' : undefined,
      cancellationReason: !isCompleted
        ? 'Cliente cancelou por motivos pessoais'
        : undefined,
      requiresTransport: requiresTransport,
      pickupCode: requiresTransport ? generateCode() : undefined,
      deliveryCode: requiresTransport ? generateCode() : undefined,
      pickupConfirmedAt:
        requiresTransport && isCompleted
          ? new Date(appointmentDate.getTime() - 30 * 60 * 1000)
          : undefined,
      deliveryConfirmedAt:
        requiresTransport && isCompleted
          ? new Date(appointmentDate.getTime() + totalDuration * 60 * 1000)
          : undefined,
      completedAt: isCompleted
        ? new Date(appointmentDate.getTime() + totalDuration * 60 * 1000)
        : undefined,
      business: randomBusiness.business,
      businessId: randomBusiness.business.id,
      client: randomUser,
      clientId: randomUser.id,
      pets: selectedPets,
      services: selectedServices,
      // Campos legacy para compatibilidade
      pet: selectedPets[0],
      petId: selectedPets[0].id,
      service: selectedServices[0],
      serviceId: selectedServices[0].id,
    });

    const savedAppointment = await appointmentRepository.save(appointment);
    createdAppointments.push(savedAppointment);
  }

  console.log(
    `✅ Criados ${createdAppointments.length} agendamentos históricos`,
  );
  console.log(
    `   - ${createdAppointments.filter((apt) => apt.status === AppointmentStatus.COMPLETED).length} concluídos`,
  );
  console.log(
    `   - ${createdAppointments.filter((apt) => apt.status === AppointmentStatus.CANCELLED).length} cancelados`,
  );
  console.log(
    `   - ${createdAppointments.filter((apt) => apt.requiresTransport).length} com transporte`,
  );

  return createdAppointments;
}

// Função auxiliar para obter dia da semana do enum a partir de uma data
function getDayOfWeekFromDate(date: Date): DayOfWeek {
  const dayMap: { [key: number]: DayOfWeek } = {
    0: DayOfWeek.SUNDAY,
    1: DayOfWeek.MONDAY,
    2: DayOfWeek.TUESDAY,
    3: DayOfWeek.WEDNESDAY,
    4: DayOfWeek.THURSDAY,
    5: DayOfWeek.FRIDAY,
    6: DayOfWeek.SATURDAY,
  };
  return dayMap[date.getDay()];
}

async function seedReviews(appointments: Appointment[]) {
  const reviewRepository = AppDataSource.getRepository(Review);

  const completedAppointments = appointments.filter(
    (apt) => apt.status === AppointmentStatus.COMPLETED,
  );
  const reviewComments = [
    'Excelente atendimento! Meu pet ficou muito bem cuidado.',
    'Profissionais muito atenciosos e carinhosos com os animais.',
    'Serviço de qualidade, recomendo para todos os tutores.',
    'Ambiente limpo e organizado, equipe muito competente.',
    'Meu cachorro adorou o banho e tosa, ficou lindo!',
    'Atendimento rápido e eficiente, preço justo.',
    'Veterinário muito experiente, diagnóstico preciso.',
    'Transporte seguro e pontual, pet chegou bem.',
    'Instalações modernas e bem equipadas.',
    'Equipe muito profissional e cuidadosa.',
  ];

  const businessResponses = [
    'Muito obrigado pelo feedback! Ficamos felizes em atender você e seu pet.',
    'Agradecemos a confiança! Estamos sempre à disposição.',
    'Que bom que gostaram do serviço! Até a próxima visita.',
    'Obrigado pela avaliação! Nosso objetivo é sempre o melhor cuidado.',
    'Ficamos muito felizes com seu comentário! Volte sempre.',
  ];

  const createdReviews: Review[] = [];

  // Criar reviews para 90% dos agendamentos concluídos (aumentado para mais reviews)
  for (const appointment of completedAppointments) {
    // Lógica especial: o último business (Pet Care Novo) terá apenas 10% chance de review
    const isLastBusiness = appointment.business.name === 'Pet Care Novo';
    const reviewChance = isLastBusiness ? 0.1 : 0.9; // 10% vs 90%

    if (Math.random() <= reviewChance) {
      const rating =
        Math.random() < 0.8
          ? Math.random() < 0.6
            ? 5
            : 4
          : Math.random() < 0.7
            ? 3
            : Math.random() < 0.8
              ? 2
              : 1;
      const hasComment = Math.random() > 0.3;
      const hasBusinessResponse = Math.random() > 0.4;

      const review = reviewRepository.create({
        rating: rating,
        comment: hasComment
          ? reviewComments[Math.floor(Math.random() * reviewComments.length)]
          : undefined,
        businessResponse: hasBusinessResponse
          ? businessResponses[
              Math.floor(Math.random() * businessResponses.length)
            ]
          : undefined,
        businessResponseAt: hasBusinessResponse
          ? new Date(
              appointment.completedAt!.getTime() +
                Math.random() * 7 * 24 * 60 * 60 * 1000,
            )
          : undefined,
        isActive: true,
        isReported: false,
        userId: appointment.clientId,
        businessId: appointment.businessId,
        appointmentId: appointment.id,
        user: appointment.client,
        business: appointment.business,
        appointment: appointment,
      });

      const savedReview = await reviewRepository.save(review);
      createdReviews.push(savedReview);
    }
  }

  console.log(`✅ Criadas ${createdReviews.length} avaliações`);
  console.log(
    `   - Média de rating: ${(createdReviews.reduce((sum, review) => sum + review.rating, 0) / createdReviews.length).toFixed(1)} estrelas`,
  );
  console.log(
    `   - ${createdReviews.filter((review) => review.businessResponse).length} com resposta do estabelecimento`,
  );

  return createdReviews;
}

async function seedPayments(appointments: Appointment[]) {
  const paymentRepository = AppDataSource.getRepository(Payment);

  // Filtrar appointments concluídos que devem ter pagamentos
  const completedAppointments = appointments.filter(
    (apt) =>
      apt.status === AppointmentStatus.COMPLETED &&
      apt.paymentStatus === PaymentStatus.PAID &&
      apt.totalAmount > 0,
  );

  const createdPayments: Payment[] = [];
  const paymentMethods = [PaymentMethod.CREDIT_CARD, PaymentMethod.PIX];

  console.log(
    `📦 Creating payments for ${completedAppointments.length} completed appointments...`,
  );

  for (const appointment of completedAppointments) {
    // Definir status do pagamento baseado na idade do appointment
    const daysSinceCompletion = Math.floor(
      (new Date().getTime() - appointment.completedAt!.getTime()) /
        (1000 * 60 * 60 * 24),
    );
    let paymentStatus: PaymentEntityStatus;
    let paidAt: Date | undefined;

    if (daysSinceCompletion > 7) {
      // Appointments mais antigos que 7 dias estão pagos
      paymentStatus = PaymentEntityStatus.PAID;
      paidAt = new Date(
        appointment.completedAt!.getTime() +
          Math.random() * 3 * 24 * 60 * 60 * 1000,
      ); // Pago até 3 dias após conclusão
    } else if (daysSinceCompletion <= 1) {
      // Appointments muito recentes podem estar processando
      paymentStatus =
        Math.random() > 0.7
          ? PaymentEntityStatus.PROCESSING
          : PaymentEntityStatus.PAID;
      paidAt =
        paymentStatus === PaymentEntityStatus.PAID
          ? new Date(
              appointment.completedAt!.getTime() +
                Math.random() * 24 * 60 * 60 * 1000,
            )
          : undefined;
    } else {
      // Appointments de 2-7 dias atrás, maioria pagos
      paymentStatus =
        Math.random() > 0.9
          ? PaymentEntityStatus.PROCESSING
          : PaymentEntityStatus.PAID;
      paidAt =
        paymentStatus === PaymentEntityStatus.PAID
          ? new Date(
              appointment.completedAt!.getTime() +
                Math.random() * 2 * 24 * 60 * 60 * 1000,
            )
          : undefined;
    }

    const payment = paymentRepository.create({
      amount: appointment.totalAmount,
      userId: appointment.clientId,
      businessId: appointment.businessId,
      description: `Pagamento - ${appointment.service?.name || 'Serviço'} para ${appointment.pet?.name || appointment.pets?.[0]?.name || 'Pet'}`,
      status: paymentStatus,
      method: paymentMethods[Math.floor(Math.random() * paymentMethods.length)],
      provider: PaymentProvider.PAGARME,
      paidAt: paidAt,
      externalTransactionId:
        paymentStatus === PaymentEntityStatus.PAID
          ? `tran_${Math.random().toString(36).substr(2, 9)}`
          : undefined,
      externalOrderId: `order_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: appointment.appointmentDate,
      updatedAt: paidAt || appointment.appointmentDate,
      // Relations
      user: appointment.client,
      business: appointment.business,
    });

    const savedPayment = await paymentRepository.save(payment);
    createdPayments.push(savedPayment);
  }

  console.log(`✅ Criados ${createdPayments.length} pagamentos`);
  console.log(
    `   - ${createdPayments.filter((p) => p.status === PaymentEntityStatus.PAID).length} pagos`,
  );
  console.log(
    `   - ${createdPayments.filter((p) => p.status === PaymentEntityStatus.PROCESSING).length} processando`,
  );
  console.log(
    `   - ${createdPayments.filter((p) => p.method === PaymentMethod.CREDIT_CARD).length} cartão de crédito`,
  );
  console.log(
    `   - ${createdPayments.filter((p) => p.method === PaymentMethod.PIX).length} PIX`,
  );

  return createdPayments;
}

async function seed() {
  console.log('🚀 Initializing database connection...');
  await AppDataSource.initialize();

  console.log('🌱 Starting comprehensive seed...');

  // Limpar dados existentes se necessário
  console.log('🧹 Cleaning existing data...');
  await AppDataSource.query('TRUNCATE TABLE payments CASCADE');
  await AppDataSource.query('TRUNCATE TABLE reviews CASCADE');
  await AppDataSource.query('TRUNCATE TABLE appointment_services CASCADE');
  await AppDataSource.query('TRUNCATE TABLE appointment_pets CASCADE');
  await AppDataSource.query('TRUNCATE TABLE appointments CASCADE');
  await AppDataSource.query('TRUNCATE TABLE service_prices CASCADE');
  await AppDataSource.query('TRUNCATE TABLE services CASCADE');
  await AppDataSource.query('TRUNCATE TABLE business_break_times CASCADE');
  await AppDataSource.query('TRUNCATE TABLE business_operating_hours CASCADE');
  await AppDataSource.query('TRUNCATE TABLE businesses CASCADE');
  await AppDataSource.query('TRUNCATE TABLE pets CASCADE');
  await AppDataSource.query('TRUNCATE TABLE breeds CASCADE');
  await AppDataSource.query('TRUNCATE TABLE addresses CASCADE');
  await AppDataSource.query('TRUNCATE TABLE users CASCADE');

  // Executar seed em ordem
  console.log('\n📋 Seeding structure:');
  console.log('1. Users & Pets');
  console.log('2. Businesses & Operating Hours');
  console.log('3. Business Break Times');
  console.log('4. Services (including mandatory TAXI_PET)');
  console.log('5. Historical Appointments (90 days, avoiding break times)');
  console.log('6. Reviews for completed appointments');
  console.log('7. Payments for completed appointments\n');

  const users = await seedUsers();
  const breeds = await seedBreeds();
  const pets = await seedPets(users);
  const businesses = await seedBusinesses();
  await seedOpeningHours(businesses);
  await seedBreakTimes(businesses);
  const services = await seedServices(businesses);
  const appointments = await seedAppointments(
    businesses,
    users,
    pets,
    services,
  );
  const reviews = await seedReviews(appointments);
  const payments = await seedPayments(appointments);

  console.log('\n🎉 Seed completed successfully!');
  console.log('📊 Summary:');
  console.log(`   👥 Users: ${users.length}`);
  console.log(`   🐕 Pets: ${pets.length}`);
  console.log(`   🐾 Breeds: ${breeds.length}`);
  console.log(`   🏢 Businesses: ${businesses.length}`);
  console.log(`   🛠️ Services: ${services.length} (all categories covered)`);
  console.log(`   📅 Appointments: ${appointments.length} (last 90 days)`);
  console.log(`   ⭐ Reviews: ${reviews.length}`);
  console.log(`   💳 Payments: ${payments.length}`);

  // Atualizar ratings dos businesses após criar as reviews
  console.log('\n🔄 Updating business ratings...');
  const businessRepository = AppDataSource.getRepository(Business);

  for (const businessInfo of businesses) {
    const business = businessInfo.business;
    const businessReviews = reviews.filter(
      (review) => review.businessId === business.id,
    );

    if (businessReviews.length > 0) {
      const totalRating = businessReviews.reduce(
        (sum, review) => sum + review.rating,
        0,
      );
      const averageRating = totalRating / businessReviews.length;

      await businessRepository.update(business.id, {
        rating: Math.round(averageRating * 10) / 10,
        reviewCount: businessReviews.length,
      });

      console.log(
        `   - ${business.name}: ${businessReviews.length} reviews, rating ${Math.round(averageRating * 10) / 10}`,
      );
    } else {
      console.log(`   - ${business.name}: 0 reviews (NOVO)`);
    }
  }

  console.log('\n✅ Business ratings updated!');

  await AppDataSource.destroy();
}

seed().catch((error) => {
  console.error('❌ Error during seed:', error);
  process.exit(1);
});
