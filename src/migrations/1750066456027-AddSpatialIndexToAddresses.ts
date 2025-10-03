// kiba-backend-server/src/migrations/[timestamp]-AddSpatialIndexToAddresses.ts

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSpatialIndexToAddresses1750066456027
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Criar índice para otimizar consultas baseadas em coordenadas
    await queryRunner.query(`
      CREATE INDEX idx_address_coordinates ON addresses (latitude, longitude)
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
    `);

    // Opcional: Adicionar também um índice para cada coluna individualmente
    // para otimizar outras consultas que possam filtrar apenas por latitude ou longitude
    await queryRunner.query(`
      CREATE INDEX idx_address_latitude ON addresses (latitude)
      WHERE latitude IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_address_longitude ON addresses (longitude)
      WHERE longitude IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remover os índices na ordem inversa
    await queryRunner.query(`DROP INDEX IF EXISTS idx_address_longitude`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_address_latitude`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_address_coordinates`);
  }
}
