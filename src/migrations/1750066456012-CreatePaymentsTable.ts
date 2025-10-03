import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePaymentsTable1750066456012 implements MigrationInterface {
    name = 'CreatePaymentsTable1750066456012';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create enums for payments
        await queryRunner.query(`CREATE TYPE "public"."payment_status_enum_v2" AS ENUM('pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded')`);
        await queryRunner.query(`CREATE TYPE "public"."payment_method_enum" AS ENUM('credit_card', 'pix')`);
        await queryRunner.query(`CREATE TYPE "public"."payment_provider_enum" AS ENUM('pagarme', 'manual')`);

        // Create payments table
        await queryRunner.query(`
            CREATE TABLE "payments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "amount" numeric(10,2) NOT NULL,
                "status" "public"."payment_status_enum_v2" NOT NULL DEFAULT 'pending',
                "method" "public"."payment_method_enum",
                "provider" "public"."payment_provider_enum" NOT NULL DEFAULT 'manual',
                "externalTransactionId" varchar,
                "externalOrderId" varchar,
                "externalResponse" text,
                "description" text,
                "notes" text,
                "refundedAmount" numeric(10,2) NOT NULL DEFAULT '0',
                "feePercentage" numeric(5,4),
                "feeAmount" numeric(10,2),
                "paidAt" timestamp,
                "refundedAt" timestamp,
                "expiresAt" timestamp,
                "userId" uuid NOT NULL,
                "businessId" uuid NOT NULL,
                "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "PK_payments" PRIMARY KEY ("id"),
                CONSTRAINT "FK_payments_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_payments_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);

        // Create indexes for better performance
        await queryRunner.query(`CREATE INDEX "IDX_payments_status" ON "payments" ("status")`);
        await queryRunner.query(`CREATE INDEX "IDX_payments_user" ON "payments" ("userId")`);
        await queryRunner.query(`CREATE INDEX "IDX_payments_business" ON "payments" ("businessId")`);
        await queryRunner.query(`CREATE INDEX "IDX_payments_external_transaction" ON "payments" ("externalTransactionId")`);
        await queryRunner.query(`CREATE INDEX "IDX_payments_external_order" ON "payments" ("externalOrderId")`);
        await queryRunner.query(`CREATE INDEX "IDX_payments_created_at" ON "payments" ("createdAt")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop indexes
        await queryRunner.query(`DROP INDEX "IDX_payments_created_at"`);
        await queryRunner.query(`DROP INDEX "IDX_payments_external_order"`);
        await queryRunner.query(`DROP INDEX "IDX_payments_external_transaction"`);
        await queryRunner.query(`DROP INDEX "IDX_payments_business"`);
        await queryRunner.query(`DROP INDEX "IDX_payments_user"`);
        await queryRunner.query(`DROP INDEX "IDX_payments_status"`);

        // Drop table
        await queryRunner.query(`DROP TABLE "payments"`);

        // Drop enums
        await queryRunner.query(`DROP TYPE "public"."payment_provider_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payment_method_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payment_status_enum_v2"`);
    }
} 