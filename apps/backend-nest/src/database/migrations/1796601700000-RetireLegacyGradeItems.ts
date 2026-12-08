import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RetireLegacyGradeItems1796601700000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE grade_items SET is_active = false
      WHERE scope_course_id IS NULL AND is_active = true
        AND lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))
          IN ('parciales', 'examen final', 'segundo turno');

      CREATE OR REPLACE FUNCTION reject_retired_grade_item_selection() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'UPDATE' AND NEW.id_grade_item IS NOT DISTINCT FROM OLD.id_grade_item
          AND NEW.id_grade_scheme IS NOT DISTINCT FROM OLD.id_grade_scheme THEN
          RETURN NEW;
        END IF;
        IF EXISTS (
          SELECT 1 FROM grade_items WHERE id_grade_item = NEW.id_grade_item
            AND scope_course_id IS NULL
            AND lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))
              IN ('parciales', 'examen final', 'segundo turno')
        ) THEN
          RAISE EXCEPTION 'El tipo de evaluación está retirado' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END
      $$;
      CREATE OR REPLACE TRIGGER ck_retired_grade_item_selection
        BEFORE INSERT OR UPDATE OF id_grade_scheme, id_grade_item ON grade_scheme_details
        FOR EACH ROW EXECUTE FUNCTION reject_retired_grade_item_selection();
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('La reactivación requiere revisar el estado previo de cada tipo.'),
    );
  }
}
