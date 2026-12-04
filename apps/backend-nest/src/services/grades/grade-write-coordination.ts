import { createHash } from 'node:crypto';
import { EntityManager } from 'typeorm';

type GradeCell = { enrollmentId: number; activityId: number };

export function compareGradeCells(a: GradeCell, b: GradeCell) {
  return a.enrollmentId - b.enrollmentId || a.activityId - b.activityId;
}

export async function lockGradeCells(manager: EntityManager, cells: readonly GradeCell[]) {
  // Negative first key reserves the two-int namespace for enrollment/activity grades.
  await manager.query(
    `SELECT pg_advisory_xact_lock(-cell.enrollment_id, cell.activity_id)
     FROM unnest($1::int[], $2::int[]) AS cell(enrollment_id, activity_id)
     ORDER BY cell.enrollment_id, cell.activity_id`,
    [cells.map((cell) => cell.enrollmentId), cells.map((cell) => cell.activityId)],
  );
}

export function gradeAuditKey(correlationId: string, cell: GradeCell) {
  const bytes = createHash('sha256')
    .update(
      JSON.stringify(['grade-bulk-confirm-v1', correlationId, cell.enrollmentId, cell.activityId]),
    )
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

export function isGradeWriteConflict(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === '40001' || error.code === '40P01')
  );
}

export async function retryGradeWrite<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      if (attempt === 3 || !isGradeWriteConflict(error)) throw error;
    }
  }
}
