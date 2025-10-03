import { MigrationInterface, QueryRunner } from "typeorm";

export class UpdateBreedsTableStructure1750066456003 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Create the pet_type_enum if it doesn't exist
        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "public"."pet_type_enum" AS ENUM('dog', 'cat');
            EXCEPTION
                WHEN duplicate_object THEN null;
            END $$
        `);

        // 2. Add the new columns
        await queryRunner.query(`ALTER TABLE "breeds" ADD COLUMN "petType" "public"."pet_type_enum"`);
        await queryRunner.query(`ALTER TABLE "breeds" ADD COLUMN "defaultSize" "public"."pet_size_enum"`);
        await queryRunner.query(`ALTER TABLE "breeds" ADD COLUMN "isActive" boolean DEFAULT true`);

        // 3. Migrate existing data from species to petType
        await queryRunner.query(`
            UPDATE "breeds" 
            SET "petType" = CASE 
                WHEN LOWER("species") = 'dog' OR LOWER("species") = 'cachorro' THEN 'dog'::pet_type_enum
                WHEN LOWER("species") = 'cat' OR LOWER("species") = 'gato' THEN 'cat'::pet_type_enum
                ELSE 'dog'::pet_type_enum
            END
        `);

        // 4. Set default sizes for existing breeds (using correct enum values)
        await queryRunner.query(`
            UPDATE "breeds" 
            SET "defaultSize" = 'MEDIUM'::pet_size_enum
            WHERE "defaultSize" IS NULL
        `);

        // 5. Make the new columns NOT NULL
        await queryRunner.query(`ALTER TABLE "breeds" ALTER COLUMN "petType" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "breeds" ALTER COLUMN "defaultSize" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "breeds" ALTER COLUMN "isActive" SET NOT NULL`);

        // 6. Drop the old species column and its constraint
        await queryRunner.query(`ALTER TABLE "breeds" DROP CONSTRAINT "UQ_breeds_name_species"`);
        await queryRunner.query(`ALTER TABLE "breeds" DROP COLUMN "species"`);

        // 7. Create new unique constraint
        await queryRunner.query(`ALTER TABLE "breeds" ADD CONSTRAINT "UQ_breeds_name_petType" UNIQUE ("name", "petType")`);

        // 8. Update the name column to have proper length constraint
        await queryRunner.query(`ALTER TABLE "breeds" ALTER COLUMN "name" TYPE varchar(100)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Reverse the migration
        await queryRunner.query(`ALTER TABLE "breeds" DROP CONSTRAINT "UQ_breeds_name_petType"`);
        await queryRunner.query(`ALTER TABLE "breeds" ADD COLUMN "species" varchar NOT NULL DEFAULT 'dog'`);
        
        // Migrate data back
        await queryRunner.query(`
            UPDATE "breeds" 
            SET "species" = CASE 
                WHEN "petType" = 'dog' THEN 'dog'
                WHEN "petType" = 'cat' THEN 'cat'
                ELSE 'dog'
            END
        `);

        await queryRunner.query(`ALTER TABLE "breeds" ADD CONSTRAINT "UQ_breeds_name_species" UNIQUE ("name", "species")`);
        await queryRunner.query(`ALTER TABLE "breeds" DROP COLUMN "isActive"`);
        await queryRunner.query(`ALTER TABLE "breeds" DROP COLUMN "defaultSize"`);
        await queryRunner.query(`ALTER TABLE "breeds" DROP COLUMN "petType"`);
        await queryRunner.query(`ALTER TABLE "breeds" ALTER COLUMN "name" TYPE varchar`);
    }
} 