import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateStaffTables1734567890000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create staff table
    await queryRunner.createTable(
      new Table({
        name: 'staff',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'name',
            type: 'varchar',
          },
          {
            name: 'email',
            type: 'varchar',
          },
          {
            name: 'role',
            type: 'enum',
            enum: ['driver', 'groomer', 'veterinarian', 'receptionist', 'manager'],
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['invited', 'active', 'inactive', 'suspended'],
            default: "'invited'",
          },
          {
            name: 'businessId',
            type: 'uuid',
          },
          {
            name: 'userId',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'inviteToken',
            type: 'varchar',
            isNullable: true,
          },
          {
            name: 'invitedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'joinedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'permissions',
            type: 'text',
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
        ],
        foreignKeys: [
          {
            columnNames: ['businessId'],
            referencedTableName: 'businesses',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
          {
            columnNames: ['userId'],
            referencedTableName: 'users',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
    );

    // Create staff_invites table
    await queryRunner.createTable(
      new Table({
        name: 'staff_invites',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'email',
            type: 'varchar',
          },
          {
            name: 'name',
            type: 'varchar',
          },
          {
            name: 'role',
            type: 'enum',
            enum: ['driver', 'groomer', 'veterinarian', 'receptionist', 'manager'],
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'accepted', 'expired', 'cancelled'],
            default: "'pending'",
          },
          {
            name: 'token',
            type: 'varchar',
          },
          {
            name: 'businessId',
            type: 'uuid',
          },
          {
            name: 'invitedBy',
            type: 'uuid',
          },
          {
            name: 'expiresAt',
            type: 'timestamp',
          },
          {
            name: 'acceptedAt',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
        ],
        foreignKeys: [
          {
            columnNames: ['businessId'],
            referencedTableName: 'businesses',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
    );

    // Create indexes
    await queryRunner.createIndex(
      'staff',
      new TableIndex({
        name: 'IDX_STAFF_BUSINESS_ID',
        columnNames: ['businessId'],
      }),
    );

    await queryRunner.createIndex(
      'staff',
      new TableIndex({
        name: 'IDX_STAFF_USER_ID',
        columnNames: ['userId'],
      }),
    );

    await queryRunner.createIndex(
      'staff',
      new TableIndex({
        name: 'IDX_STAFF_EMAIL',
        columnNames: ['email'],
      }),
    );

    await queryRunner.createIndex(
      'staff',
      new TableIndex({
        name: 'IDX_STAFF_INVITE_TOKEN',
        columnNames: ['inviteToken'],
      }),
    );

    await queryRunner.createIndex(
      'staff_invites',
      new TableIndex({
        name: 'IDX_STAFF_INVITES_BUSINESS_ID',
        columnNames: ['businessId'],
      }),
    );

    await queryRunner.createIndex(
      'staff_invites',
      new TableIndex({
        name: 'IDX_STAFF_INVITES_TOKEN',
        columnNames: ['token'],
      }),
    );

    await queryRunner.createIndex(
      'staff_invites',
      new TableIndex({
        name: 'IDX_STAFF_INVITES_EMAIL',
        columnNames: ['email'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('staff_invites');
    await queryRunner.dropTable('staff');
  }
} 