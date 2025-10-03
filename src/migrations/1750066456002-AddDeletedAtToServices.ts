import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddDeletedAtToServices1750066456002 implements MigrationInterface {
    name = 'AddDeletedAtToServices1750066456002';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn('services', new TableColumn({
            name: 'deletedAt',
            type: 'timestamp',
            isNullable: true,
            default: null,
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('services', 'deletedAt');
    }
} 