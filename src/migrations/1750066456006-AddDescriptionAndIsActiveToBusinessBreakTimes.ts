import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDescriptionAndIsActiveToBusinessBreakTimes1750066456006 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Adicionar coluna description
        await queryRunner.query(`ALTER TABLE "business_break_times" ADD COLUMN "description" varchar`);
        
        // Adicionar coluna isActive com default true
        await queryRunner.query(`ALTER TABLE "business_break_times" ADD COLUMN "isActive" boolean NOT NULL DEFAULT true`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover as colunas adicionadas
        await queryRunner.query(`ALTER TABLE "business_break_times" DROP COLUMN "isActive"`);
        await queryRunner.query(`ALTER TABLE "business_break_times" DROP COLUMN "description"`);
    }
} 