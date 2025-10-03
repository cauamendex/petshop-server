import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateClientNoticesTable1750066456025 implements MigrationInterface {
    name = 'CreateClientNoticesTable1750066456025'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create client_notices table
        await queryRunner.query(`
            CREATE TABLE "client_notices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clientId" uuid NOT NULL,
                "noticeId" uuid NOT NULL,
                "isRead" boolean NOT NULL DEFAULT false,
                "readAt" TIMESTAMP,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_client_notices" PRIMARY KEY ("id")
            )
        `);

        // Create indexes
        await queryRunner.query(`
            CREATE INDEX "IDX_client_notices_clientId" ON "client_notices" ("clientId")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_client_notices_noticeId" ON "client_notices" ("noticeId")
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_client_notices_unique" ON "client_notices" ("clientId", "noticeId")
        `);

        // Add foreign keys
        await queryRunner.query(`
            ALTER TABLE "client_notices" 
            ADD CONSTRAINT "FK_client_notices_client" 
            FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "client_notices" 
            ADD CONSTRAINT "FK_client_notices_notice" 
            FOREIGN KEY ("noticeId") REFERENCES "admin_notices"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop foreign keys
        await queryRunner.query(`ALTER TABLE "client_notices" DROP CONSTRAINT "FK_client_notices_notice"`);
        await queryRunner.query(`ALTER TABLE "client_notices" DROP CONSTRAINT "FK_client_notices_client"`);

        // Drop indexes
        await queryRunner.query(`DROP INDEX "public"."IDX_client_notices_unique"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_client_notices_noticeId"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_client_notices_clientId"`);

        // Drop table
        await queryRunner.query(`DROP TABLE "client_notices"`);
    }
} 