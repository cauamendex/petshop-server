import { MigrationInterface, QueryRunner } from "typeorm";

export class FixPetsTableStructure1750066456005 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Adicionar valores faltantes ao enum pet_type_enum existente
        await queryRunner.query(`ALTER TYPE "pet_type_enum" ADD VALUE IF NOT EXISTS 'bird'`);
        await queryRunner.query(`ALTER TYPE "pet_type_enum" ADD VALUE IF NOT EXISTS 'other'`);

        // 2. Adicionar a coluna type
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "type" "pet_type_enum" NOT NULL DEFAULT 'dog'`);

        // 3. Renomear species para breed (string)
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "species" TO "breed"`);

        // 4. Adicionar a coluna birthDate
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "birthDate" date`);

        // 5. Renomear specialInstructions para description
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "specialInstructions" TO "description"`);

        // 6. Renomear photo para photoUrl
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "photo" TO "photoUrl"`);

        // 7. Remover colunas não utilizadas na nova entidade
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "age"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "gender"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "isNeutered"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "hasAllergies"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "allergiesDescription"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "hasHealthIssues"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "healthIssuesDescription"`);

        // 8. Remover a foreign key constraint com breeds (não usada na nova entidade)
        await queryRunner.query(`ALTER TABLE "pets" DROP CONSTRAINT "FK_pets_breed"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "breedId"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Reverter as mudanças
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "breedId" uuid`);
        await queryRunner.query(`ALTER TABLE "pets" ADD CONSTRAINT "FK_pets_breed" FOREIGN KEY ("breedId") REFERENCES breeds(id) ON DELETE SET NULL`);
        
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "healthIssuesDescription" varchar`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "hasHealthIssues" boolean`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "allergiesDescription" varchar`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "hasAllergies" boolean`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "isNeutered" boolean`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "gender" varchar`);
        await queryRunner.query(`ALTER TABLE "pets" ADD COLUMN "age" integer`);
        
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "photoUrl" TO "photo"`);
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "description" TO "specialInstructions"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "birthDate"`);
        await queryRunner.query(`ALTER TABLE "pets" RENAME COLUMN "breed" TO "species"`);
        await queryRunner.query(`ALTER TABLE "pets" DROP COLUMN "type"`);
    }
} 