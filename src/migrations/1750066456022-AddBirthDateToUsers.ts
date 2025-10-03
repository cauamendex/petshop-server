import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddBirthDateToUsers1750066456022 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn('users', new TableColumn({
      name: 'birthDate',
      type: 'varchar',
      isNullable: true,
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'birthDate');
  }
} 