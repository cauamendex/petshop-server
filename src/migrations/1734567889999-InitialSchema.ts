import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1734567889999 implements MigrationInterface {
    name = 'InitialSchema1734567889999';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create enums
        await queryRunner.query(`CREATE TYPE "public"."business_type_enum" AS ENUM('PETSHOP', 'VETERINARIA', 'HOTEL', 'CRECHE', 'TAXI_PET', 'ADESTRAMENTO', 'TOSA_BANHO', 'OUTROS')`);
        await queryRunner.query(`CREATE TYPE "public"."service_category_enum" AS ENUM('BANHO', 'TOSA', 'BANHO_TOSA', 'CONSULTA', 'VACINA', 'CIRURGIA', 'EXAME', 'HOTEL', 'CRECHE', 'PASSEIO', 'TAXI_PET', 'ADESTRAMENTO', 'OUTROS')`);
        await queryRunner.query(`CREATE TYPE "public"."pet_size_enum" AS ENUM('SMALL', 'MEDIUM', 'LARGE')`);
        await queryRunner.query(`CREATE TYPE "public"."appointments_status_enum" AS ENUM('pending', 'confirmed', 'driver_assigned', 'pickup_in_progress', 'pet_collected', 'going_to_establishment', 'in_service', 'delivery_in_progress', 'going_to_you', 'pet_delivered', 'completed', 'cancelled', 'no_show')`);
        await queryRunner.query(`CREATE TYPE "public"."day_of_week_enum" AS ENUM('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY')`);
        await queryRunner.query(`CREATE TYPE "public"."payment_status_enum" AS ENUM('pending', 'paid', 'refunded')`);
        await queryRunner.query(`CREATE TYPE "public"."appointment_type_enum" AS ENUM('client_request', 'owner_break_time')`);

        // Create users table
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "email" varchar NOT NULL, "password" varchar NOT NULL, "phone" varchar NOT NULL, "isEmailVerified" boolean NOT NULL DEFAULT false, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);

        // Create addresses table
        await queryRunner.query(`CREATE TABLE "addresses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "cep" varchar NOT NULL, "street" varchar NOT NULL, "number" varchar NOT NULL, "complement" varchar, "neighborhood" varchar NOT NULL, "city" varchar NOT NULL, "state" varchar NOT NULL, "country" varchar NOT NULL DEFAULT 'Brasil', "latitude" numeric(10,8), "longitude" numeric(11,8), "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_745d8f43d3af10ab8247465e450" PRIMARY KEY ("id"))`);

        // Create businesses table
        await queryRunner.query(`CREATE TABLE "businesses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "ownerName" varchar NOT NULL, "description" varchar, "type" "public"."business_type_enum" NOT NULL DEFAULT 'PETSHOP', "email" varchar NOT NULL, "password" varchar NOT NULL, "phone" varchar NOT NULL, "logo" varchar, "isActive" boolean NOT NULL DEFAULT true, "isEmailVerified" boolean NOT NULL DEFAULT false, "rating" numeric(3,2) NOT NULL DEFAULT '0', "reviewCount" integer NOT NULL DEFAULT '0', "addressId" uuid, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UQ_58444e5a0b9df9e2f4b8b9e9e9e" UNIQUE ("email"), CONSTRAINT "REL_3d1e1f5e3e3e3e3e3e3e3e3e3e" UNIQUE ("addressId"), CONSTRAINT "FK_3d1e1f5e3e3e3e3e3e3e3e3e3e" FOREIGN KEY ("addressId") REFERENCES "addresses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION, CONSTRAINT "PK_7cd9442f7288b5c9e3e8e9e9e9e" PRIMARY KEY ("id"))`);

        // Create business_operating_hours table
        await queryRunner.query(`CREATE TABLE "business_operating_hours" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "dayOfWeek" "public"."day_of_week_enum" NOT NULL, "isOpen" boolean NOT NULL DEFAULT true, "openTime" varchar, "closeTime" varchar, "businessId" uuid NOT NULL, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_business_operating_hours" PRIMARY KEY ("id"), CONSTRAINT "FK_business_operating_hours_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create business_break_times table
        await queryRunner.query(`CREATE TABLE "business_break_times" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "dayOfWeek" "public"."day_of_week_enum" NOT NULL, "startTime" varchar NOT NULL, "endTime" varchar NOT NULL, "businessId" uuid NOT NULL, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_business_break_times" PRIMARY KEY ("id"), CONSTRAINT "FK_business_break_times_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create services table
        await queryRunner.query(`CREATE TABLE "services" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "description" varchar, "category" "public"."service_category_enum" NOT NULL, "durationMinutes" integer, "maxDistance" numeric(5,2), "isActive" boolean NOT NULL DEFAULT true, "businessId" uuid NOT NULL, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"), CONSTRAINT "FK_services_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create service_prices table
        await queryRunner.query(`CREATE TABLE "service_prices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "petSize" "public"."pet_size_enum" NOT NULL, "price" numeric(10,2) NOT NULL, "serviceId" uuid NOT NULL, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_service_prices" PRIMARY KEY ("id"), CONSTRAINT "FK_service_prices_service" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create breeds table
        await queryRunner.query(`CREATE TABLE "breeds" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "species" varchar NOT NULL, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UQ_breeds_name_species" UNIQUE ("name", "species"), CONSTRAINT "PK_breeds" PRIMARY KEY ("id"))`);

        // Create pets table
        await queryRunner.query(`CREATE TABLE "pets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "species" varchar NOT NULL, "size" "public"."pet_size_enum" NOT NULL, "weight" numeric(5,2), "age" integer, "gender" varchar, "isNeutered" boolean, "hasAllergies" boolean, "allergiesDescription" varchar, "hasHealthIssues" boolean, "healthIssuesDescription" varchar, "specialInstructions" varchar, "photo" varchar, "ownerId" uuid NOT NULL, "breedId" uuid, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_pets" PRIMARY KEY ("id"), CONSTRAINT "FK_pets_owner" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_pets_breed" FOREIGN KEY ("breedId") REFERENCES "breeds"("id") ON DELETE SET NULL ON UPDATE NO ACTION)`);

        // Create categories table
        await queryRunner.query(`CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" varchar NOT NULL, "description" varchar, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "UQ_categories_name" UNIQUE ("name"), CONSTRAINT "PK_categories" PRIMARY KEY ("id"))`);

        // Create appointments table
        await queryRunner.query(`CREATE TABLE "appointments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "appointmentDate" date NOT NULL, "appointmentTime" varchar NOT NULL, "durationMinutes" integer NOT NULL, "type" "public"."appointment_type_enum" NOT NULL DEFAULT 'client_request', "status" "public"."appointments_status_enum" NOT NULL DEFAULT 'pending', "paymentStatus" "public"."payment_status_enum" NOT NULL DEFAULT 'pending', "totalAmount" numeric(10,2) NOT NULL DEFAULT '0', "notes" text, "cancellationReason" text, "holdExpiresAt" timestamp, "holdByClientId" uuid, "isHold" boolean NOT NULL DEFAULT false, "pickupCode" varchar(4), "deliveryCode" varchar(4), "pickupConfirmedAt" timestamp, "deliveryConfirmedAt" timestamp, "driverNotes" text, "requiresTransport" boolean NOT NULL DEFAULT false, "businessId" uuid NOT NULL, "clientId" uuid, "petId" uuid, "serviceId" uuid, "completedAt" timestamp, "reviewRequested" boolean NOT NULL DEFAULT false, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_appointments" PRIMARY KEY ("id"), CONSTRAINT "FK_appointments_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_appointments_client" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_appointments_pet" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_appointments_service" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create appointment_pets table (junction table)
        await queryRunner.query(`CREATE TABLE "appointment_pets" ("appointmentId" uuid NOT NULL, "petId" uuid NOT NULL, CONSTRAINT "PK_appointment_pets" PRIMARY KEY ("appointmentId", "petId"), CONSTRAINT "FK_appointment_pets_appointment" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_appointment_pets_pet" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create appointment_services table (junction table)
        await queryRunner.query(`CREATE TABLE "appointment_services" ("appointmentId" uuid NOT NULL, "serviceId" uuid NOT NULL, CONSTRAINT "PK_appointment_services" PRIMARY KEY ("appointmentId", "serviceId"), CONSTRAINT "FK_appointment_services_appointment" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_appointment_services_service" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);

        // Create reviews table
        await queryRunner.query(`CREATE TABLE "reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "rating" integer NOT NULL, "comment" text, "response" text, "userId" uuid NOT NULL, "businessId" uuid NOT NULL, "appointmentId" uuid, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PK_reviews" PRIMARY KEY ("id"), CONSTRAINT "FK_reviews_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_reviews_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_reviews_appointment" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE NO ACTION)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop tables in reverse order
        await queryRunner.query(`DROP TABLE "reviews"`);
        await queryRunner.query(`DROP TABLE "appointment_services"`);
        await queryRunner.query(`DROP TABLE "appointment_pets"`);
        await queryRunner.query(`DROP TABLE "appointments"`);
        await queryRunner.query(`DROP TABLE "categories"`);
        await queryRunner.query(`DROP TABLE "pets"`);
        await queryRunner.query(`DROP TABLE "breeds"`);
        await queryRunner.query(`DROP TABLE "service_prices"`);
        await queryRunner.query(`DROP TABLE "services"`);
        await queryRunner.query(`DROP TABLE "business_break_times"`);
        await queryRunner.query(`DROP TABLE "business_operating_hours"`);
        await queryRunner.query(`DROP TABLE "businesses"`);
        await queryRunner.query(`DROP TABLE "addresses"`);
        await queryRunner.query(`DROP TABLE "users"`);

        // Drop enums
        await queryRunner.query(`DROP TYPE "public"."appointment_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payment_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."day_of_week_enum"`);
        await queryRunner.query(`DROP TYPE "public"."appointments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."pet_size_enum"`);
        await queryRunner.query(`DROP TYPE "public"."service_category_enum"`);
        await queryRunner.query(`DROP TYPE "public"."business_type_enum"`);
    }
} 