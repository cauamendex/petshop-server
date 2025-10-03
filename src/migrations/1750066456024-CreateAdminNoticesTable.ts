import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAdminNoticesTable1750066456024 implements MigrationInterface {
    name = 'CreateAdminNoticesTable1750066456024'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create admin_notices table
        await queryRunner.query(`
            CREATE TYPE "public"."admin_notices_audience_enum" AS ENUM('all_users', 'businesses', 'clients')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."admin_notices_status_enum" AS ENUM('draft', 'sent')
        `);
        await queryRunner.query(`
            CREATE TABLE "admin_notices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "title" character varying NOT NULL,
                "body" text NOT NULL,
                "audience" "public"."admin_notices_audience_enum" NOT NULL DEFAULT 'all_users',
                "status" "public"."admin_notices_status_enum" NOT NULL DEFAULT 'draft',
                "sentAt" TIMESTAMP,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_admin_notices" PRIMARY KEY ("id")
            )
        `);

        // Create business_notices table
        await queryRunner.query(`
            CREATE TABLE "business_notices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "businessId" uuid NOT NULL,
                "noticeId" uuid NOT NULL,
                "isRead" boolean NOT NULL DEFAULT false,
                "readAt" TIMESTAMP,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_business_notices" PRIMARY KEY ("id")
            )
        `);

        // Create indexes
        await queryRunner.query(`
            CREATE INDEX "IDX_business_notices_businessId" ON "business_notices" ("businessId")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_business_notices_noticeId" ON "business_notices" ("noticeId")
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_business_notices_unique" ON "business_notices" ("businessId", "noticeId")
        `);

        // Add foreign keys
        await queryRunner.query(`
            ALTER TABLE "business_notices" 
            ADD CONSTRAINT "FK_business_notices_business" 
            FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "business_notices" 
            ADD CONSTRAINT "FK_business_notices_notice" 
            FOREIGN KEY ("noticeId") REFERENCES "admin_notices"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop foreign keys
        await queryRunner.query(`ALTER TABLE "business_notices" DROP CONSTRAINT "FK_business_notices_notice"`);
        await queryRunner.query(`ALTER TABLE "business_notices" DROP CONSTRAINT "FK_business_notices_business"`);

        // Drop indexes
        await queryRunner.query(`DROP INDEX "public"."IDX_business_notices_unique"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_business_notices_noticeId"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_business_notices_businessId"`);

        // Drop tables
        await queryRunner.query(`DROP TABLE "business_notices"`);
        await queryRunner.query(`DROP TABLE "admin_notices"`);

        // Drop enums
        await queryRunner.query(`DROP TYPE "public"."admin_notices_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."admin_notices_audience_enum"`);
    }
} 