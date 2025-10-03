import { MigrationInterface, QueryRunner } from "typeorm";

export class FixAddressesTableStructure1750066456004 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Adicionar a coluna name (obrigatória)
        await queryRunner.query(`ALTER TABLE "addresses" ADD COLUMN "name" varchar NOT NULL DEFAULT 'Endereço'`);

        // 2. Renomear cep para zipCode
        await queryRunner.query(`ALTER TABLE "addresses" RENAME COLUMN "cep" TO "zipCode"`);

        // 3. Adicionar a coluna isPrimary
        await queryRunner.query(`ALTER TABLE "addresses" ADD COLUMN "isPrimary" boolean NOT NULL DEFAULT false`);

        // 4. Adicionar a coluna userId para a relação com User
        await queryRunner.query(`ALTER TABLE "addresses" ADD COLUMN "userId" uuid`);

        // 5. Criar a foreign key constraint para userId
        await queryRunner.query(`ALTER TABLE "addresses" ADD CONSTRAINT "FK_addresses_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE`);

        // 6. Remover a coluna country (não é usada na entidade)
        await queryRunner.query(`ALTER TABLE "addresses" DROP COLUMN "country"`);

        // 7. Remover o default da coluna name após adicionar
        await queryRunner.query(`ALTER TABLE "addresses" ALTER COLUMN "name" DROP DEFAULT`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Reverter as mudanças
        await queryRunner.query(`ALTER TABLE "addresses" ADD COLUMN "country" varchar NOT NULL DEFAULT 'Brasil'`);
        await queryRunner.query(`ALTER TABLE "addresses" DROP CONSTRAINT "FK_addresses_user"`);
        await queryRunner.query(`ALTER TABLE "addresses" DROP COLUMN "userId"`);
        await queryRunner.query(`ALTER TABLE "addresses" DROP COLUMN "isPrimary"`);
        await queryRunner.query(`ALTER TABLE "addresses" RENAME COLUMN "zipCode" TO "cep"`);
        await queryRunner.query(`ALTER TABLE "addresses" DROP COLUMN "name"`);
    }
} 