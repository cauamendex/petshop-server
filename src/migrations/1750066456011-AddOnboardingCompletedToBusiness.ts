import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddOnboardingCompletedToBusiness1750066456011 implements MigrationInterface {
    name = 'AddOnboardingCompletedToBusiness1750066456011';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn('businesses', new TableColumn({
            name: 'onboardingCompleted',
            type: 'boolean',
            default: false,
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('businesses', 'onboardingCompleted');
    }
} 