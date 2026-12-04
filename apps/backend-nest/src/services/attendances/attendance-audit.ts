import { createHash, randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import {
  attendanceDateValue,
  getAttendanceSessionState,
} from '@common/utils/attendance-session-policy';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { AuditEvent } from '../audit/audit-event';
import { AuditService } from '../audit/audit.service';

type SessionEvent = Extract<AuditEvent, { entityType: 'ATTENDANCE_SESSION' }>;
type MarkEvent = Extract<AuditEvent, { entityType: 'ATTENDANCE' }>;

function digest(value: string | null | undefined) {
  return value ? createHash('sha256').update(value).digest('hex') : null;
}

export function sessionAuditState(
  session: AttendanceSession,
  now: Date,
): NonNullable<SessionEvent['before']> {
  return {
    date: attendanceDateValue(session.date),
    mode: session.mode,
    state: getAttendanceSessionState(session, now),
    topicDigest: digest(session.topic),
    activityDigest: digest(session.activity),
    locationConfigured: session.latitude != null && session.longitude != null,
    radiusMeters: session.radiusMeters ?? null,
    maximumAcceptedAccuracy: session.maximumAcceptedAccuracy ?? null,
    startsAt: session.startsAt ?? null,
    endsAt: session.endsAt ?? null,
    openedAt: session.openedAt ?? null,
    closedAt: session.closedAt ?? null,
    cancelledAt: session.cancelledAt ?? null,
  };
}

export class AttendanceAuditWrite {
  private readonly correlationId: string;

  constructor(
    private readonly audit: AuditService,
    private readonly manager: EntityManager,
    private readonly session: AttendanceSession,
    private readonly idUser: number,
    private readonly operationId?: string,
  ) {
    this.correlationId = operationId ?? randomUUID();
  }

  private identity(step: string, enrollmentId?: number) {
    const session = this.session;
    const owner = session.assistantEnrollment;
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          'attendance:v1',
          this.correlationId,
          session.idAttendanceSession,
          step,
          enrollmentId,
        ]),
      )
      .digest('hex');
    return {
      actor: { type: 'USER' as const, id: this.idUser },
      outcome: 'CONFIRMED' as const,
      origin: 'HTTP' as const,
      correlationId: this.correlationId,
      operationId: this.operationId,
      idempotencyKey: `${key.slice(0, 8)}-${key.slice(8, 12)}-4${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`,
      context: {
        attendanceSessionId: session.idAttendanceSession,
        ...(owner.course?.idCourse ? { courseId: owner.course.idCourse } : {}),
        ...(typeof owner.course?.group === 'number' ? { group: owner.course.group } : {}),
        ...(owner.semester?.idSemester ? { semesterId: owner.semester.idSemester } : {}),

        ...(enrollmentId === undefined ? {} : { enrollmentId }),
      },
      metadata: { assistantEnrollmentId: owner.idEnrollment },
    };
  }

  sessionChange(
    before: SessionEvent['before'],
    after: SessionEvent['after'],
    removedMarks?: number,
  ) {
    const event: SessionEvent = {
      ...this.identity('session'),
      entityType: 'ATTENDANCE_SESSION',
      entityId: this.session.idAttendanceSession,
      action: !before ? 'CREATE' : !after ? 'DELETE' : 'UPDATE',
      before,
      after,
    };
    if (removedMarks !== undefined && event.metadata) event.metadata.processedCount = removedMarks;
    return this.audit.record(this.manager, event);
  }

  markChange(enrollmentId: number, before: Attendance | null, after: Attendance | null): MarkEvent {
    const mark = after ?? before!;
    const snapshot = (row: Attendance | null) =>
      row && {
        status: row.status,
        method: row.registrationMethod,
        observationDigest: digest(row.observation),
      };
    return {
      ...this.identity('mark', enrollmentId),
      entityType: 'ATTENDANCE',
      entityId: mark.idAttendance,
      action: !before ? 'CREATE' : !after ? 'DELETE' : 'UPDATE',
      before: snapshot(before),
      after: snapshot(after),
    };
  }

  reference(mark: Attendance, attendanceAuditEventId: number) {
    return this.audit.record(this.manager, {
      ...this.identity('combined-reference', mark.enrollment.idEnrollment),
      entityType: 'ATTENDANCE',
      entityId: mark.idAttendance,
      action: 'REFERENCE',
      attendanceAuditEventId,
      before: null,
      after: null,
    });
  }

  marks(events: readonly MarkEvent[]) {
    return this.audit.recordMany(this.manager, events);
  }
}
