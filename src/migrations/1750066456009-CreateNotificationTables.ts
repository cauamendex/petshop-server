import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateNotificationTables1750066456009 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Criar enum para notification_type
        await queryRunner.query(`
            CREATE TYPE "notification_type_enum" AS ENUM (
                'status_update',
                'driver_arriving', 
                'reminder',
                'promotion',
                'coupon'
            )
        `);

        // 2. Criar enum para notification_status
        await queryRunner.query(`
            CREATE TYPE "notification_status_enum" AS ENUM (
                'pending',
                'sent',
                'delivered',
                'failed'
            )
        `);

        // 3. Criar tabela device_tokens
        await queryRunner.query(`
            CREATE TABLE "device_tokens" (
                "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "pushToken" varchar NOT NULL,
                "platform" varchar NOT NULL,
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now(),
                CONSTRAINT "FK_device_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);

        // 4. Criar índices para device_tokens
        await queryRunner.query(`CREATE INDEX "IDX_device_tokens_userId" ON "device_tokens" ("userId")`);
        await queryRunner.query(`CREATE INDEX "IDX_device_tokens_userId_platform" ON "device_tokens" ("userId", "platform")`);

        // 5. Criar tabela notification_logs
        await queryRunner.query(`
            CREATE TABLE "notification_logs" (
                "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "type" "notification_type_enum" NOT NULL,
                "title" varchar NOT NULL,
                "body" varchar NOT NULL,
                "data" jsonb NULL,
                "status" "notification_status_enum" NOT NULL DEFAULT 'pending',
                "appointmentId" uuid NULL,
                "errorMessage" varchar NULL,
                "expoReceiptId" varchar NULL,
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now(),
                CONSTRAINT "FK_notification_logs_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);

        // 6. Criar índices para notification_logs
        await queryRunner.query(`CREATE INDEX "IDX_notification_logs_userId" ON "notification_logs" ("userId")`);

        // 7. Criar tabela notification_schedules
        await queryRunner.query(`
            CREATE TABLE "notification_schedules" (
                "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "type" "notification_type_enum" NOT NULL,
                "title" varchar NOT NULL,
                "body" varchar NOT NULL,
                "data" jsonb NULL,
                "scheduledFor" timestamp NOT NULL,
                "isSent" boolean NOT NULL DEFAULT false,
                "appointmentId" uuid NULL,
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now(),
                CONSTRAINT "FK_notification_schedules_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
            )
        `);

        // 8. Criar índices para notification_schedules
        await queryRunner.query(`CREATE INDEX "IDX_notification_schedules_userId" ON "notification_schedules" ("userId")`);
        await queryRunner.query(`CREATE INDEX "IDX_notification_schedules_scheduledFor" ON "notification_schedules" ("scheduledFor")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover tabelas
        await queryRunner.query(`DROP TABLE "notification_schedules"`);
        await queryRunner.query(`DROP TABLE "notification_logs"`);
        await queryRunner.query(`DROP TABLE "device_tokens"`);
        
        // Remover enums
        await queryRunner.query(`DROP TYPE "notification_status_enum"`);
        await queryRunner.query(`DROP TYPE "notification_type_enum"`);
    }
} 