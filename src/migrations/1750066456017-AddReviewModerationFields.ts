import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReviewModerationFields1750066456017 implements MigrationInterface {
    name = 'AddReviewModerationFields1750066456017'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "reviews" 
            ADD COLUMN "reportedAt" TIMESTAMP,
            ADD COLUMN "reviewedAt" TIMESTAMP,
            ADD COLUMN "reportAccepted" BOOLEAN
        `);

        // Create index for moderation queries
        await queryRunner.query(`
            CREATE INDEX "IDX_reviews_moderation" ON "reviews" ("isReported", "reportAccepted")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_reviews_moderation"`);
        await queryRunner.query(`
            ALTER TABLE "reviews" 
            DROP COLUMN "reportAccepted",
            DROP COLUMN "reviewedAt",
            DROP COLUMN "reportedAt"
        `);
    }
} 