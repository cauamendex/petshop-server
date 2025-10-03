import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateBusinessFeedbacksTable1750066456023 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Criar enum types (apenas se não existirem)
        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "feedback_type_enum" AS ENUM (
                    'Requisição',
                    'Reclamação',
                    'Avaliação',
                    'Sugestão'
                );
            EXCEPTION
                WHEN duplicate_object THEN null;
            END $$;
        `);

        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "feedback_status_enum" AS ENUM (
                    'Pendente',
                    'Em progresso',
                    'Resolvido',
                    'Negado'
                );
            EXCEPTION
                WHEN duplicate_object THEN null;
            END $$;
        `);

        // Criar tabela business_feedbacks (apenas se não existir)
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "business_feedbacks" (
                "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
                "title" varchar NOT NULL,
                "description" text NOT NULL,
                "type" "feedback_type_enum" NOT NULL DEFAULT 'Requisição',
                "status" "feedback_status_enum" NOT NULL DEFAULT 'Pendente',
                "adminResponse" text,
                "respondedAt" timestamp,
                "businessId" uuid NOT NULL,
                "createdAt" timestamp NOT NULL DEFAULT now(),
                "updatedAt" timestamp NOT NULL DEFAULT now(),
                CONSTRAINT "FK_business_feedbacks_businessId" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
            )
        `);

        // Criar índices para performance (apenas se não existirem)
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_business_feedbacks_businessId_status" ON "business_feedbacks" ("businessId", "status")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_business_feedbacks_type_status" ON "business_feedbacks" ("type", "status")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_business_feedbacks_createdAt" ON "business_feedbacks" ("createdAt")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover tabela
        await queryRunner.query(`DROP TABLE IF EXISTS "business_feedbacks"`);
        
        // Remover enum types
        await queryRunner.query(`DROP TYPE IF EXISTS "feedback_status_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "feedback_type_enum"`);
    }
} 