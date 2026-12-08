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
      CREATE FUNCTION validate_contextual_grade_item() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM grade_items item
          JOIN grade_schemes scheme ON scheme.id_grade_scheme = NEW.id_grade_scheme
          LEFT JOIN enrollments enrollment ON enrollment.id_enrollment = scheme.id_assistant_enrollment
          WHERE item.id_grade_item = NEW.id_grade_item AND item.scope_course_id IS NOT NULL
            AND (item.scope_course_id IS DISTINCT FROM enrollment.id_course
              OR item.scope_semester_id IS DISTINCT FROM enrollment.id_semester)
        ) THEN
          RAISE EXCEPTION 'El tipo de evaluación pertenece a otro contexto académico'
            USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER ck_contextual_grade_item
        BEFORE INSERT OR UPDATE OF id_grade_scheme, id_grade_item ON grade_scheme_details
        FOR EACH ROW EXECUTE FUNCTION validate_contextual_grade_item();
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

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM grade_items WHERE scope_course_id IS NOT NULL)
          OR EXISTS (SELECT 1 FROM activities WHERE NOT counts_toward_grade OR NOT include_in_report)
        THEN
          RAISE EXCEPTION 'La reversión perdería la configuración de evaluaciones';
        END IF;
      END $$;
      DROP TRIGGER ck_contextual_grade_item ON grade_scheme_details;
      DROP FUNCTION validate_contextual_grade_item();
      DROP INDEX uq_grade_item_context_name;
      DROP INDEX uq_grade_item_global_name;
      ALTER TABLE grade_items
        DROP CONSTRAINT ck_grade_item_scope,
        DROP COLUMN scope_course_id,
        DROP COLUMN scope_semester_id,
        DROP COLUMN normalized_name,
        ADD CONSTRAINT "UQ_538ae37cd7bc77d092bea870084" UNIQUE (name);
      ALTER TABLE activities DROP COLUMN counts_toward_grade, DROP COLUMN include_in_report;
    `);
  }
}
