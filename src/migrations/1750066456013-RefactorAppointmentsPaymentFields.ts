import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefactorAppointmentsPaymentFields1750066456013 implements MigrationInterface {
    name = 'RefactorAppointmentsPaymentFields1750066456013';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add paymentId column to appointments table (nullable for now)
        await queryRunner.query(`ALTER TABLE "appointments" ADD "paymentId" uuid`);
        
        // Add foreign key constraint for payment
        await queryRunner.query(`ALTER TABLE "appointments" ADD CONSTRAINT "FK_appointments_payment" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        
        // Create index for better performance
        await queryRunner.query(`CREATE INDEX "IDX_appointments_payment" ON "appointments" ("paymentId")`);

        // NOTE: We're NOT dropping paymentStatus and totalAmount yet
        // This allows for a gradual migration where we can:
        // 1. Create Payment records for existing appointments
        // 2. Link them via paymentId
        // 3. Later remove the old columns in a separate migration
        // This ensures zero downtime and data safety
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop index
        await queryRunner.query(`DROP INDEX "IDX_appointments_payment"`);
        
        // Drop foreign key constraint
        await queryRunner.query(`ALTER TABLE "appointments" DROP CONSTRAINT "FK_appointments_payment"`);
        
        // Drop paymentId column
        await queryRunner.query(`ALTER TABLE "appointments" DROP COLUMN "paymentId"`);
    }
} 