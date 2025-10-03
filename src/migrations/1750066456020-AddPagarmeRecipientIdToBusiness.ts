import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPagarmeRecipientIdToBusiness1750066456020 implements MigrationInterface {
    name = 'AddPagarmeRecipientIdToBusiness1750066456020';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add pagarmeRecipientId column to businesses table
        await queryRunner.query(`ALTER TABLE "businesses" ADD "pagarmeRecipientId" varchar`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove pagarmeRecipientId column from businesses table
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "pagarmeRecipientId"`);
    }
} 