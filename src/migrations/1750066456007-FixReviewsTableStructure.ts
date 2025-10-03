import { MigrationInterface, QueryRunner } from "typeorm";

export class FixReviewsTableStructure1750066456007 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Renomear response para businessResponse
        await queryRunner.query(`ALTER TABLE "reviews" RENAME COLUMN "response" TO "businessResponse"`);
        
        // Adicionar coluna businessResponseAt
        await queryRunner.query(`ALTER TABLE "reviews" ADD COLUMN "businessResponseAt" timestamp`);
        
        // Adicionar colunas faltantes
        await queryRunner.query(`ALTER TABLE "reviews" ADD COLUMN "isActive" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD COLUMN "isReported" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD COLUMN "reportReason" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Reverter as mudanças
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "reportReason"`);
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "isReported"`);
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "isActive"`);
        await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "businessResponseAt"`);
        await queryRunner.query(`ALTER TABLE "reviews" RENAME COLUMN "businessResponse" TO "response"`);
    }
} 