import { MigrationInterface, QueryRunner } from 'typeorm';

export class AcademicRoleScope1796688000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE users ADD COLUMN admin_career_id integer,
      ADD CONSTRAINT fk_users_admin_career FOREIGN KEY (admin_career_id) REFERENCES careers(id_career)`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('La reversión requiere preservar las asignaciones administrativas.'),
    );
  }
}
