import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDocumentToUsers1750066456021 implements MigrationInterface {
    name = 'AddDocumentToUsers1750066456021';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add document column to users table
        await queryRunner.query(`ALTER TABLE "users" ADD "document" varchar`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove document column from users table
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "document"`);
    }
} 