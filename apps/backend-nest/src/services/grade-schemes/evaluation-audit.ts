import { createHash, randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { Activity } from 'src/entities/activities/activity.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { GradeScheme } from 'src/entities/grade-schemes/grade-schemes.entity';
import type { AuditContext, AuditEvent } from '../audit/audit-event';
import { AuditService } from '../audit/audit.service';

export const evaluationDigest = (value: string | null | undefined) =>
  value == null ? null : createHash('sha256').update(value).digest('hex');

export const evaluationName = (value: string) => ({
  name: value.slice(0, 512),
  nameDigest: value.length > 512 ? evaluationDigest(value) : null,
});

export function evaluationContext(enrollment?: Enrollment | null): AuditContext {
  return {
    ...(enrollment && { enrollmentId: enrollment.idEnrollment }),
    ...(enrollment?.course && {
      courseId: enrollment.course.idCourse,
      group: enrollment.course.group,
    }),
    ...(enrollment?.semester && { semesterId: enrollment.semester.idSemester }),
  };
}

export function activityState(activity: Activity) {
  return {
    criterionId: activity.gradeSchemeDetail.idGradeSchemeDetail,
    ...evaluationName(activity.name),
    descriptionDigest: evaluationDigest(activity.description),
    publicationDate: activity.publicationDate ?? null,
    dueDate: activity.dueDate,
    countsTowardGrade: activity.countsTowardGrade ?? true,
    includeInReport: activity.includeInReport ?? true,
    isActive: activity.isActive,
  };
}

export function schemeState(scheme: GradeScheme) {
  return {
    ...evaluationName(scheme.name ?? ''),
    descriptionDigest: evaluationDigest(scheme.description),
    assistantPercentage: scheme.assistantPercentage ?? null,
    ...(scheme.assistantEnrollment && {
      attendanceEnabled: scheme.attendanceEnabled ?? true,
      practicesEnabled: scheme.practicesEnabled ?? true,
    }),
    isActive: scheme.isActive ?? true,
    courseIds: (scheme.courses ?? []).map(({ idCourse }) => idCourse),
    criteria: (scheme.details ?? []).map((detail) => ({
      detailId: detail.idGradeSchemeDetail,
      itemId: detail.gradeItem.idGradeItem,
      percentage: detail.percentage,
      permissionWeight: detail.permissionWeight,
      order: detail.order,
      isActive: detail.isActive,
    })),
  };
}

export function schemeContext(scheme: GradeScheme): AuditContext {
  if (scheme.assistantEnrollment) return evaluationContext(scheme.assistantEnrollment);
  const [course] = scheme.courses ?? [];
  return course && scheme.courses.length === 1
    ? { courseId: course.idCourse, group: course.group }
    : {};
}

export function readScheme(manager: EntityManager, idGradeScheme: number) {
  return manager.getRepository(GradeScheme).findOneOrFail({
    where: { idGradeScheme },
    relations: {
      details: { gradeItem: true },
      courses: true,
      assistantEnrollment: { course: true, semester: true },
    },
  });
}

type EvaluationEvent = Extract<
  AuditEvent,
  { entityType: 'ACTIVITY' | 'GRADE_ITEM' | 'GRADE_SCHEME' | 'COURSE_GRADE_SCHEME' }
>;
type EvaluationChange = {
  [E in EvaluationEvent['entityType']]: Pick<
    Extract<EvaluationEvent, { entityType: E }>,
    'entityType' | 'entityId' | 'before' | 'after' | 'context'
  >;
}[EvaluationEvent['entityType']];

export function recordEvaluation(
  audit: AuditService,
  manager: EntityManager,
  actorId: number,
  change: EvaluationChange,
  operationId?: string,
  correlationId = operationId ?? randomUUID(),
) {
  return audit.record(manager, {
    ...change,
    action: change.before === null ? 'CREATE' : 'UPDATE',
    actor: { type: 'USER', id: actorId },
    outcome: 'CONFIRMED',
    origin: 'HTTP',
    operationId,
    correlationId,
    idempotencyKey: randomUUID(),
  });
}
