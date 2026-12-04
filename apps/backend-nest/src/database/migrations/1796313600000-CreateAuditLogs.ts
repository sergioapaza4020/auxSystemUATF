import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuditLogs1796313600000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE "audit_logs" (
        "event_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "schema_version" integer NOT NULL DEFAULT 1,
        "occurred_at" timestamptz NOT NULL DEFAULT statement_timestamp(),
        "module" varchar(32) NOT NULL,
        "action" varchar(32) NOT NULL,
        "entity_type" varchar(32) NOT NULL,
        "entity_id" varchar(36) NOT NULL,
        "outcome" varchar(32) NOT NULL,
        "actor_type" varchar(32) NOT NULL,
        "actor_role" varchar(32),
        "executor_id" varchar(32),
        "origin" varchar(32) NOT NULL,
        "actor_id" integer,
        "faculty_id" integer,
        "career_id" integer,
        "course_id" integer,
        "semester_id" integer,
        "course_group" integer,
        "enrollment_id" integer,
        "attendance_session_id" integer,
        "attendance_audit_event_id" integer,
        "request_id" uuid,
        "correlation_id" uuid,
        "operation_id" uuid,
        "idempotency_key" uuid NOT NULL,
        "before" jsonb,
        "after" jsonb,
        "metadata" jsonb NOT NULL,
        CONSTRAINT "PK_audit_log" PRIMARY KEY ("event_id"),
        CONSTRAINT "UQ_audit_log_idempotency" UNIQUE ("idempotency_key"),
        CONSTRAINT "UQ_audit_log_attendance_reference" UNIQUE ("attendance_audit_event_id"),
        CONSTRAINT "CHK_audit_log_outcome" CHECK (outcome IN ('CONFIRMED', 'REJECTED', 'FAILED', 'PARTIAL')),
        CONSTRAINT "CHK_audit_log_actor" CHECK (((actor_type = 'USER' AND actor_id IS NOT NULL AND actor_id > 0) OR
         (actor_type = 'SERVICE' AND actor_id IS NULL AND actor_role IS NULL AND executor_id IS NOT NULL) OR
         (actor_type = 'UNKNOWN' AND actor_id IS NULL AND actor_role IS NULL AND executor_id IS NULL AND outcome <> 'CONFIRMED'))),
        CONSTRAINT "CHK_audit_log_shape" CHECK (((action = 'CREATE' AND "before" IS NULL AND "after" IS NOT NULL) OR
         (action = 'UPDATE' AND "before" IS NOT NULL AND "after" IS NOT NULL) OR
         (action = 'DELETE' AND "before" IS NOT NULL AND "after" IS NULL) OR
         (action IN ('REFERENCE', 'RESULT') AND "before" IS NULL AND "after" IS NULL))
        AND ((action = 'RESULT') = (outcome <> 'CONFIRMED'))
        AND ((action = 'REFERENCE') = (attendance_audit_event_id IS NOT NULL))
        AND (attendance_audit_event_id IS NULL OR (attendance_audit_event_id > 0 AND entity_type = 'ATTENDANCE'))),
        CONSTRAINT "CHK_audit_log_json" CHECK (("before" IS NULL OR jsonb_typeof("before") = 'object') AND
        ("after" IS NULL OR jsonb_typeof("after") = 'object') AND jsonb_typeof(metadata) = 'object'),
        CONSTRAINT "CHK_audit_log_context" CHECK (faculty_id > 0 AND career_id > 0 AND course_id > 0 AND semester_id > 0 AND
        course_group >= 0 AND enrollment_id > 0 AND attendance_session_id > 0)
      )
    `);
    await runner.query(
      'CREATE INDEX "IDX_audit_log_time" ON "audit_logs" ("occurred_at", "event_id")',
    );
    await runner.query(
      'CREATE INDEX "IDX_audit_log_entity_time" ON "audit_logs" ("entity_type", "entity_id", "occurred_at", "event_id")',
    );
    await runner.query(
      'CREATE INDEX "IDX_audit_log_actor_time" ON "audit_logs" ("actor_id", "occurred_at", "event_id")',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (!runner.isTransactionActive) throw new Error('AUDIT_LOG_ROLLBACK: transaction required');
    await runner.query('LOCK TABLE "audit_logs" IN ACCESS EXCLUSIVE MODE');
    const [result] = (await runner.query('SELECT EXISTS (SELECT 1 FROM "audit_logs") AS used')) as {
      used: boolean;
    }[];
    if (result.used) throw new Error('AUDIT_LOG_ROLLBACK: audit evidence exists');
    await runner.query('DROP TABLE "audit_logs"');
  }
}
