import { MigrationInterface, QueryRunner } from "typeorm";

export class RemoveNotificationSettingsForeignKey1750066456001 implements MigrationInterface {
    name = 'RemoveNotificationSettingsForeignKey1750066456001'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Remover a constraint de foreign key
        await queryRunner.query(`ALTER TABLE "notification_settings" DROP CONSTRAINT IF EXISTS "FK_notification_settings_user"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Recriar a constraint de foreign key se necessário reverter
        await queryRunner.query(`
            ALTER TABLE "notification_settings" 
            ADD CONSTRAINT "FK_notification_settings_user" 
            FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
        `);
    }
} 