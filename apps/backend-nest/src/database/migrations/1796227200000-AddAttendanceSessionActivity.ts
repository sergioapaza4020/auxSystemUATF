import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAttendanceSessionActivity1796227200000 implements MigrationInterface {
  name = 'AddAttendanceSessionActivity1796227200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "attendance_sessions" ADD COLUMN "activity" character varying(255)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "attendance_sessions" DROP COLUMN "activity"');
  }
}
