import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAppointmentHoldFields1749066455999 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Habilitar extensão btree_gist
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
        
        // 2. Criar índices para performance (sem constraint complexo por enquanto)
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_appointments_availability" 
            ON "appointments" ("businessId", "appointmentDate", "appointmentTime")
            WHERE "status" IN ('pending', 'confirmed', 'going_to_establishment', 'in_service', 'going_to_you')
        `);
        
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_appointments_expired_holds" 
            ON "appointments" ("holdExpiresAt")
            WHERE "isHold" = true AND "holdExpiresAt" IS NOT NULL
        `);

        // 3. Criar índice para evitar sobreposições (versão simplificada)
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "idx_appointments_time_range" 
            ON "appointments" ("businessId", "appointmentDate", "appointmentTime", "durationMinutes")
            WHERE "status" IN ('pending', 'confirmed', 'going_to_establishment', 'in_service', 'going_to_you')
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover índices
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_appointments_time_range"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_appointments_expired_holds"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "idx_appointments_availability"`);
    }
}
