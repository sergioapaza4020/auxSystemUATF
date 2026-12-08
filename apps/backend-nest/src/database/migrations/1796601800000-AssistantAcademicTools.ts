import { MigrationInterface, QueryRunner } from 'typeorm';

export class AssistantAcademicTools1796601800000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE grade_schemes
        ADD COLUMN attendance_enabled boolean NOT NULL DEFAULT true,
        ADD COLUMN practices_enabled boolean NOT NULL DEFAULT true;

      CREATE FUNCTION check_assistant_academic_tool(enrollment_id integer, tool text) RETURNS void
      LANGUAGE plpgsql AS $$
      DECLARE enabled boolean;
      BEGIN
        IF enrollment_id IS NULL THEN RETURN; END IF;
        PERFORM pg_advisory_xact_lock_shared(1796601800, enrollment_id);
        SELECT CASE tool WHEN 'attendance' THEN attendance_enabled ELSE practices_enabled END
          INTO enabled FROM grade_schemes WHERE id_assistant_enrollment = enrollment_id;
        IF enabled IS FALSE THEN
          RAISE check_violation USING CONSTRAINT = 'academic_tool_' || tool;
        END IF;
      END $$;

      CREATE FUNCTION guard_assistant_academic_tools() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.id_assistant_enrollment IS NULL THEN RETURN NEW; END IF;
        PERFORM pg_advisory_xact_lock(1796601800, NEW.id_assistant_enrollment);
        IF NOT NEW.attendance_enabled AND EXISTS (
          SELECT 1 FROM attendance_sessions
          WHERE id_assistant_enrollment = NEW.id_assistant_enrollment
            AND opened_at IS NOT NULL AND ends_at > clock_timestamp()
            AND closed_at IS NULL AND cancelled_at IS NULL
        ) THEN
          RAISE check_violation USING CONSTRAINT = 'academic_tool_attendance_open';
        END IF;
        RETURN NEW;
      END $$;

      CREATE TRIGGER guard_assistant_academic_tools BEFORE INSERT OR
        UPDATE OF attendance_enabled, practices_enabled ON grade_schemes
        FOR EACH ROW EXECUTE FUNCTION guard_assistant_academic_tools();

      CREATE FUNCTION guard_attendance_writes() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE enrollment_id integer;
      BEGIN
        IF TG_TABLE_NAME = 'attendance_sessions' THEN
          enrollment_id := NEW.id_assistant_enrollment;
          IF TG_OP = 'UPDATE' THEN
            IF (NEW.closed_at IS DISTINCT FROM OLD.closed_at AND NEW.closed_at IS NOT NULL)
               OR (NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at AND NEW.cancelled_at IS NOT NULL)
            THEN RETURN NEW; END IF;
          END IF;
        ELSE
          SELECT id_assistant_enrollment INTO enrollment_id FROM attendance_sessions
          WHERE id_attendance_session = NEW.id_attendance_session;
        END IF;
        PERFORM check_assistant_academic_tool(enrollment_id, 'attendance');
        RETURN NEW;
      END $$;

      CREATE TRIGGER guard_attendance_sessions BEFORE INSERT OR UPDATE OF
        id_assistant_enrollment, date, mode, starts_at, ends_at, opened_at
        ON attendance_sessions FOR EACH ROW EXECUTE FUNCTION guard_attendance_writes();
      CREATE TRIGGER guard_attendance_marks BEFORE INSERT OR UPDATE ON attendances
        FOR EACH ROW EXECUTE FUNCTION guard_attendance_writes();

      CREATE FUNCTION guard_practice_writes() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE enrollment_id integer;
      BEGIN
        SELECT scheme.id_assistant_enrollment INTO enrollment_id
        FROM grade_scheme_details detail
        JOIN grade_items item USING (id_grade_item)
        JOIN grade_schemes scheme USING (id_grade_scheme)
        WHERE detail.id_grade_scheme_detail = NEW.id_grade_scheme_detail
          AND item.scope_course_id IS NULL AND item.name = 'Prácticas'
        FOR KEY SHARE OF detail;
        PERFORM check_assistant_academic_tool(enrollment_id, 'practices');
        RETURN NEW;
      END $$;

      CREATE TRIGGER guard_practice_activities BEFORE INSERT OR UPDATE ON activities
        FOR EACH ROW EXECUTE FUNCTION guard_practice_writes();
      CREATE TRIGGER guard_practice_grades BEFORE INSERT OR UPDATE ON grades
        FOR EACH ROW EXECUTE FUNCTION guard_practice_writes();
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM grade_schemes WHERE NOT attendance_enabled OR NOT practices_enabled)
        THEN RAISE EXCEPTION 'La reversión perdería la configuración de herramientas académicas'; END IF;
      END $$;
      DROP TRIGGER guard_practice_grades ON grades;
      DROP TRIGGER guard_practice_activities ON activities;
      DROP TRIGGER guard_attendance_marks ON attendances;
      DROP TRIGGER guard_attendance_sessions ON attendance_sessions;
      DROP TRIGGER guard_assistant_academic_tools ON grade_schemes;
      DROP FUNCTION guard_practice_writes(), guard_attendance_writes(),
        guard_assistant_academic_tools(), check_assistant_academic_tool(integer, text);
      ALTER TABLE grade_schemes DROP COLUMN attendance_enabled, DROP COLUMN practices_enabled;
    `);
  }
}
