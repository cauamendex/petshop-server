import { Injectable, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class DatabaseSetupService implements OnModuleInit {
  constructor(private dataSource: DataSource) {}

  async onModuleInit() {
    await this.setupDatabaseConstraints();
  }

  private async setupDatabaseConstraints() {
    try {
      // 1. Habilitar extensão btree_gist
      await this.dataSource.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
      
      // 2. Verificar se a constraint já existe
      const constraintExists = await this.dataSource.query(`
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'no_overlap_appointments'
      `);
      
      if (constraintExists.length === 0) {
        // 3. Primeiro, vamos criar uma função IMMUTABLE para calcular o fim do appointment
        await this.dataSource.query(`
          CREATE OR REPLACE FUNCTION calculate_appointment_end(
            appointment_date DATE, 
            appointment_time TIME, 
            duration_minutes INTEGER
          ) RETURNS TIMESTAMP AS $$
          BEGIN
            RETURN appointment_date + appointment_time + (duration_minutes || ' minutes')::INTERVAL;
          END;
          $$ LANGUAGE plpgsql IMMUTABLE;
        `);

        // 4. Criar função IMMUTABLE para calcular o início do appointment
        await this.dataSource.query(`
          CREATE OR REPLACE FUNCTION calculate_appointment_start(
            appointment_date DATE, 
            appointment_time TIME
          ) RETURNS TIMESTAMP AS $$
          BEGIN
            RETURN appointment_date + appointment_time;
          END;
          $$ LANGUAGE plpgsql IMMUTABLE;
        `);
        
        // 5. Adicionar constraint de exclusão usando as funções IMMUTABLE
        await this.dataSource.query(`
          ALTER TABLE "appointments" 
          ADD CONSTRAINT "no_overlap_appointments" 
          EXCLUDE USING GIST (
            "businessId" WITH =,
            tsrange(
              calculate_appointment_start("appointmentDate", "appointmentTime"),
              calculate_appointment_end("appointmentDate", "appointmentTime", "durationMinutes")
            ) WITH &&
          )
          WHERE (
            "status" IN ('pending', 'confirmed', 'going_to_establishment', 'in_service', 'going_to_you') 
            AND "type" = 'client_request'
          )
        `);
        
        console.log('✅ Constraint de não sobreposição criada com sucesso');
      }
      
      // 6. Criar índices para performance (se não existirem)
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS "idx_appointments_availability" 
        ON "appointments" ("businessId", "appointmentDate", "appointmentTime")
        WHERE "status" IN ('pending', 'confirmed', 'going_to_establishment', 'in_service', 'going_to_you')
      `);
      
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS "idx_appointments_expired_holds" 
        ON "appointments" ("holdExpiresAt")
        WHERE "isHold" = true AND "holdExpiresAt" IS NOT NULL
      `);
      
      console.log('✅ Configuração do banco para agendamentos concluída');
      
    } catch (error) {
      console.error('❌ Erro ao configurar constraints do banco:', error.message);
      // Não fazemos throw para não quebrar a inicialização da app
    }
  }
} 