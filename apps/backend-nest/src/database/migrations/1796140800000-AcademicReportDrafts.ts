import { MigrationInterface, QueryRunner } from 'typeorm';

export class AcademicReportDrafts1796140800000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE "academic_report_drafts" (
        "id_academic_report_draft" serial PRIMARY KEY,
        "id_enrollment" integer NOT NULL,
        "id_assistant" integer NOT NULL,
        "id_course" integer NOT NULL,
        "id_semester" integer NOT NULL,
        "course_group" integer NOT NULL,
        "data" jsonb NOT NULL,
        "schema_version" integer NOT NULL DEFAULT 1,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_academic_report_context" UNIQUE
          ("id_enrollment", "id_assistant", "id_course", "id_semester", "course_group"),
        CONSTRAINT "FK_academic_report_enrollment" FOREIGN KEY ("id_enrollment")
          REFERENCES "enrollments" ("id_enrollment") ON DELETE CASCADE
      )
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (!runner.isTransactionActive) throw new Error('REPORT_DRAFT_ROLLBACK: transaction required');
    await runner.query('LOCK TABLE "academic_report_drafts" IN ACCESS EXCLUSIVE MODE');
    const [result] = (await runner.query(
      'SELECT EXISTS (SELECT 1 FROM "academic_report_drafts") AS used',
    )) as { used: boolean }[];
    if (result.used) throw new Error('REPORT_DRAFT_ROLLBACK: drafts exist');
    await runner.query('DROP TABLE "academic_report_drafts"');
  }
}
