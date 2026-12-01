import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCategoriesAndTransactionsTables1764556800000
  implements MigrationInterface
{
  name = 'CreateCategoriesAndTransactionsTables1764556800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(100) NOT NULL,
        "type" varchar(16) NOT NULL CHECK ("type" IN ('income', 'expense')),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categories_user_name_type" ON "categories" ("user_id", LOWER("name"), "type");`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_categories_user_type" ON "categories" ("user_id", "type");`,
    );
    await queryRunner.query(`
      CREATE TABLE "transactions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "category_id" uuid NOT NULL REFERENCES "categories"("id") ON DELETE RESTRICT,
        "type" varchar(16) NOT NULL CHECK ("type" IN ('income', 'expense')),
        "amount" bigint NOT NULL CHECK ("amount" > 0),
        "note" varchar(255),
        "occurred_at" date NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_transactions_user_occurred" ON "transactions" ("user_id", "occurred_at" DESC, "created_at" DESC);`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_transactions_category" ON "transactions" ("category_id");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "transactions";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "categories";`);
  }
}
