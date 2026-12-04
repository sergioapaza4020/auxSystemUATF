import { MigrationInterface, QueryRunner } from 'typeorm';

export class TrackAdministrativeRecoveryCorrelation1796313660000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE password_recovery_requests ADD COLUMN audit_correlation_id uuid',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE password_recovery_requests DROP COLUMN audit_correlation_id');
  }
}
