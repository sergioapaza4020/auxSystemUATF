import { Check, Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';
import type { AuditMetadata, AuditProjection } from '../../services/audit/audit-event';

@Entity('audit_logs')
@Unique('UQ_audit_log_idempotency', ['idempotencyKey'])
@Unique('UQ_audit_log_attendance_reference', ['attendanceAuditEventId'])
@Index('IDX_audit_log_time', ['occurredAt', 'eventId'])
@Index('IDX_audit_log_entity_time', ['entityType', 'entityId', 'occurredAt', 'eventId'])
@Index('IDX_audit_log_actor_time', ['actorId', 'occurredAt', 'eventId'])
@Check('CHK_audit_log_outcome', `outcome IN ('CONFIRMED', 'REJECTED', 'FAILED', 'PARTIAL')`)
@Check(
  'CHK_audit_log_actor',
  `((actor_type = 'USER' AND actor_id IS NOT NULL AND actor_id > 0) OR
         (actor_type = 'SERVICE' AND actor_id IS NULL AND actor_role IS NULL AND executor_id IS NOT NULL) OR
         (actor_type = 'UNKNOWN' AND actor_id IS NULL AND actor_role IS NULL AND executor_id IS NULL AND outcome <> 'CONFIRMED'))`,
)
@Check(
  'CHK_audit_log_shape',
  `((action = 'CREATE' AND "before" IS NULL AND "after" IS NOT NULL) OR
         (action = 'UPDATE' AND "before" IS NOT NULL AND "after" IS NOT NULL) OR
         (action = 'DELETE' AND "before" IS NOT NULL AND "after" IS NULL) OR
         (action IN ('REFERENCE', 'RESULT') AND "before" IS NULL AND "after" IS NULL))
        AND ((action = 'RESULT') = (outcome <> 'CONFIRMED'))
        AND ((action = 'REFERENCE') = (attendance_audit_event_id IS NOT NULL))
        AND (attendance_audit_event_id IS NULL OR (attendance_audit_event_id > 0 AND entity_type = 'ATTENDANCE'))`,
)
@Check(
  'CHK_audit_log_json',
  `("before" IS NULL OR jsonb_typeof("before") = 'object') AND
        ("after" IS NULL OR jsonb_typeof("after") = 'object') AND jsonb_typeof(metadata) = 'object'`,
)
@Check(
  'CHK_audit_log_context',
  `faculty_id > 0 AND career_id > 0 AND course_id > 0 AND semester_id > 0 AND
        course_group >= 0 AND enrollment_id > 0 AND attendance_session_id > 0`,
)
export class AuditLog {
  @PrimaryGeneratedColumn('uuid', {
    name: 'event_id',
    primaryKeyConstraintName: 'PK_audit_log',
  })
  eventId: string;

  @Column({ name: 'schema_version', type: 'integer', default: 1 })
  schemaVersion: number;

  @Column({ name: 'occurred_at', type: 'timestamptz', default: () => 'statement_timestamp()' })
  occurredAt: Date;

  @Column({ name: 'module', type: 'varchar', length: 32 })
  module: string;

  @Column({ name: 'action', type: 'varchar', length: 32 })
  action: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 32 })
  entityType: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 36 })
  entityId: string;

  @Column({ name: 'outcome', type: 'varchar', length: 32 })
  outcome: string;

  @Column({ name: 'actor_type', type: 'varchar', length: 32 })
  actorType: string;

  @Column({ name: 'actor_role', type: 'varchar', length: 32, nullable: true })
  actorRole: string | null;

  @Column({ name: 'executor_id', type: 'varchar', length: 32, nullable: true })
  executorId: string | null;

  @Column({ name: 'origin', type: 'varchar', length: 32 })
  origin: string;

  @Column({ name: 'actor_id', type: 'integer', nullable: true })
  actorId: number | null;

  @Column({ name: 'faculty_id', type: 'integer', nullable: true })
  facultyId: number | null;

  @Column({ name: 'career_id', type: 'integer', nullable: true })
  careerId: number | null;

  @Column({ name: 'course_id', type: 'integer', nullable: true })
  courseId: number | null;

  @Column({ name: 'semester_id', type: 'integer', nullable: true })
  semesterId: number | null;

  @Column({ name: 'course_group', type: 'integer', nullable: true })
  group: number | null;

  @Column({ name: 'enrollment_id', type: 'integer', nullable: true })
  enrollmentId: number | null;

  @Column({ name: 'attendance_session_id', type: 'integer', nullable: true })
  attendanceSessionId: number | null;

  @Column({ name: 'attendance_audit_event_id', type: 'integer', nullable: true })
  attendanceAuditEventId: number | null;

  @Column({ name: 'request_id', type: 'uuid', nullable: true })
  requestId: string | null;

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlationId: string | null;

  @Column({ name: 'operation_id', type: 'uuid', nullable: true })
  operationId: string | null;

  @Column({ name: 'idempotency_key', type: 'uuid' })
  idempotencyKey: string;

  @Column({ name: 'before', type: 'jsonb', nullable: true })
  before: AuditProjection | null;

  @Column({ name: 'after', type: 'jsonb', nullable: true })
  after: AuditProjection | null;

  @Column({ name: 'metadata', type: 'jsonb' })
  metadata: AuditMetadata;
}
