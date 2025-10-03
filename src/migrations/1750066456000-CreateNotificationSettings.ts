import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class CreateNotificationSettings1750066456000 implements MigrationInterface {
    name = 'CreateNotificationSettings1750066456000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(
            new Table({
                name: "notification_settings",
                columns: [
                    {
                        name: "id",
                        type: "uuid",
                        isPrimary: true,
                        generationStrategy: "uuid",
                        default: "uuid_generate_v4()"
                    },
                    {
                        name: "userId",
                        type: "uuid",
                        isUnique: true
                    },
                    {
                        name: "emailNotifications",
                        type: "boolean",
                        default: true
                    },
                    {
                        name: "pushNotifications",
                        type: "boolean",
                        default: false
                    },
                    {
                        name: "smsNotifications",
                        type: "boolean",
                        default: false
                    },
                    {
                        name: "marketingEmails",
                        type: "boolean",
                        default: true
                    },
                    {
                        name: "appointmentReminders",
                        type: "boolean",
                        default: true
                    },
                    {
                        name: "statusUpdates",
                        type: "boolean",
                        default: true
                    },
                    {
                        name: "promotionalOffers",
                        type: "boolean",
                        default: false
                    },
                    {
                        name: "createdAt",
                        type: "timestamp",
                        default: "now()"
                    },
                    {
                        name: "updatedAt",
                        type: "timestamp",
                        default: "now()"
                    }
                ],
                foreignKeys: [
                    {
                        name: "FK_notification_settings_user",
                        columnNames: ["userId"],
                        referencedTableName: "users",
                        referencedColumnNames: ["id"],
                        onDelete: "CASCADE"
                    }
                ],
                indices: [
                    {
                        name: "IDX_notification_settings_userId",
                        columnNames: ["userId"]
                    }
                ]
            }),
            true
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable("notification_settings");
    }
} 