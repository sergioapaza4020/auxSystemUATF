import { MigrationInterface, QueryRunner } from 'typeorm';

export class GradeConfiguration1796601600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('grade_items');
    const uniqueName = table?.uniques.find(
      ({ columnNames }) => columnNames.length === 1 && columnNames[0] === 'name',
    );
    if (!uniqueName) throw new Error('Falta la restricción histórica de grade_items.name');
    await queryRunner.dropUniqueConstraint('grade_items', uniqueName);
    await queryRunner.query(`
      ALTER TABLE grade_items
        ADD scope_course_id integer REFERENCES courses(id_course),
        ADD scope_semester_id integer REFERENCES semesters(id_semester),
        ADD normalized_name varchar,
        ADD CONSTRAINT ck_grade_item_scope CHECK (
          (scope_course_id IS NULL AND scope_semester_id IS NULL AND normalized_name IS NULL)
          OR (scope_course_id IS NOT NULL AND scope_semester_id IS NOT NULL AND normalized_name IS NOT NULL)
        );
      CREATE UNIQUE INDEX uq_grade_item_global_name ON grade_items (name) WHERE scope_course_id IS NULL;
      CREATE UNIQUE INDEX uq_grade_item_context_name
        ON grade_items (scope_course_id, scope_semester_id, normalized_name)
        WHERE scope_course_id IS NOT NULL;
      ALTER TABLE activities
        ADD counts_toward_grade boolean NOT NULL DEFAULT true,
        ADD include_in_report boolean NOT NULL DEFAULT true;
    `);
    await queryRunner.query(`
      INSERT INTO grade_items (name)
      SELECT 'Laboratorio'
      WHERE NOT EXISTS (SELECT 1 FROM grade_items WHERE lower(trim(name)) = 'laboratorio')
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'La reversión requiere preservar los tipos y las opciones de actividades configuradas.',
      ),
    );
  }
}
