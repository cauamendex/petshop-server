import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAppointmentFunctions1750066456008 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Habilitar extensão btree_gist
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
        
        // 2. Criar função para calcular o fim do appointment
        await queryRunner.query(`
          CREATE OR REPLACE FUNCTION calculate_appointment_end(
            appointment_date DATE, 
            appointment_time VARCHAR, 
            duration_minutes INTEGER
          ) RETURNS TIMESTAMP AS $$
          BEGIN
            RETURN appointment_date + appointment_time::TIME + (duration_minutes || ' minutes')::INTERVAL;
          END;
          $$ LANGUAGE plpgsql IMMUTABLE;
        `);

        // 3. Criar função para calcular o início do appointment
        await queryRunner.query(`
          CREATE OR REPLACE FUNCTION calculate_appointment_start(
            appointment_date DATE, 
            appointment_time VARCHAR
          ) RETURNS TIMESTAMP AS $$
          BEGIN
            RETURN appointment_date + appointment_time::TIME;
          END;
          $$ LANGUAGE plpgsql IMMUTABLE;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remover as funções criadas
        await queryRunner.query(`DROP FUNCTION IF EXISTS calculate_appointment_end(DATE, VARCHAR, INTEGER)`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS calculate_appointment_start(DATE, VARCHAR)`);
    }
} 