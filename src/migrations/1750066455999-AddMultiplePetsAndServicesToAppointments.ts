import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMultiplePetsAndServicesToAppointments1750066455999 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Criar índices para performance (as tabelas já existem na migration inicial)
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_appointment_pets_appointment" 
            ON "appointment_pets" ("appointmentId")
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_appointment_pets_pet" 
            ON "appointment_pets" ("petId")
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_appointment_services_appointment" 
            ON "appointment_services" ("appointmentId")
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_appointment_services_service" 
            ON "appointment_services" ("serviceId")
        `);

        // 2. Migrar dados existentes para as tabelas de relacionamento (se houver)
        // Para agendamentos que já têm petId e serviceId, criar as relações correspondentes
        await queryRunner.query(`
            INSERT INTO "appointment_pets" ("appointmentId", "petId")
            SELECT "id", "petId" 
            FROM "appointments" 
            WHERE "petId" IS NOT NULL
            ON CONFLICT DO NOTHING
        `);

        await queryRunner.query(`
            INSERT INTO "appointment_services" ("appointmentId", "serviceId")
            SELECT "id", "serviceId" 
            FROM "appointments" 
            WHERE "serviceId" IS NOT NULL
            ON CONFLICT DO NOTHING
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover apenas os índices (as tabelas permanecem)
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_appointment_services_service"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_appointment_services_appointment"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_appointment_pets_pet"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_appointment_pets_appointment"`);
        
        // Limpar dados migrados (opcional)
        await queryRunner.query(`DELETE FROM "appointment_services"`);
        await queryRunner.query(`DELETE FROM "appointment_pets"`);
    }
} 