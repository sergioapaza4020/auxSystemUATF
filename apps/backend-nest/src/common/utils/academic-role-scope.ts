import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CourseRelations } from '@common/enums/courseRelations';
import type { FindOptionsWhere } from 'typeorm';
import type { Course } from 'src/entities/courses/courses.entity';

export const academicReadPermission = 'academic-scope.read';
const scopedRoles = ['ADMIN', 'TEACHER', 'DIRECTOR', 'DEAN'];
const administrativeScopePermissions = new Set([
  'academic-scope.manage-course',
  'academic-scope.manage-enrollment',
  'academic-scope.manage-member',
  'academic-scope.revoke-session',
]);
const scopedPermissions = new Set([
  'course.get-all',
  'course.get-one-by-id',
  'course.get-one-by-name',
]);
const ownEnrollmentPermissions = new Set([
  'enrollment.get-my-enrollments',
  'enrollment.get-my-enrollment',
  'grade.get-by-enrollment',
]);
const assistantContextPermissions = new Set([
  'enrollment.get-one-by-id',
  'enrollment.get-managed-enrollment',
  'enrollment.get-students-by-enrollment',
  'assistant-grade-scheme.get-one',
  'assistant-grade-scheme.create',
  'assistant-grade-scheme.update',
  'assistant-grade-scheme.delete',
  'assistant-grade-scheme.reactivate',
  'activity.get-all',
  'activity.get-by-grade-scheme-detail',
  'activity.create',
  'activity.update',
  'activity.delete',
  'activity.reactivate',
  'attendance.session.create',
  'attendance.session.get-by-enrollment',
  'attendance.session.get-one',
  'attendance.session.update',
  'attendance.session.delete',
  'attendance.qr.get',
  'attendance.save',
  'attendance.delete',
  'attendance.student.get',
  'grade.get-one',
  'grade.create',
  'grade.update',
  'grade.remove',
]);

export function allowsScopedPermission(actor: JwtPayload, permission: string) {
  if (permission === 'academic-scope.assign-admin') return false;
  if (administrativeScopePermissions.has(permission)) return actor.roles.includes('ADMIN');
  if (permission === academicReadPermission) return hasAcademicScope(actor);
  if (!hasAcademicScope(actor)) return true;
  if (scopedPermissions.has(permission)) return true;
  const { roles } = actor;
  if (
    (roles.includes('ASSISTANT') || roles.includes('STUDENT')) &&
    ownEnrollmentPermissions.has(permission)
  )
    return true;
  if (
    roles.includes('STUDENT') &&
    (permission === 'attendance.check-in' || permission === 'attendance.qr.check-in')
  )
    return true;
  return roles.includes('ASSISTANT') && assistantContextPermissions.has(permission);
}

export function hasAcademicScope(actor?: JwtPayload) {
  return (
    !!actor &&
    !actor.roles.includes('SUPERADMIN') &&
    scopedRoles.some((role) => actor.roles.includes(role))
  );
}

export function courseAcademicScope(actor: JwtPayload): FindOptionsWhere<Course>[] {
  if (actor.roles.includes('SUPERADMIN')) return [{}];
  const scope: FindOptionsWhere<Course>[] = [];
  const user = { idUser: actor.idUser, isActive: true };
  if (actor.roles.includes('TEACHER')) {
    scope.push(
      { userCourses: { user, isActive: true, relationType: CourseRelations.TEACHER } },
      { enrollments: { user, isActive: true, role: CourseRelations.TEACHER } },
    );
  }
  if (actor.roles.includes('DIRECTOR')) scope.push({ career: { isActive: true, director: user } });
  if (actor.roles.includes('DEAN'))
    scope.push({ career: { isActive: true, faculty: { isActive: true, dean: user } } });
  if (actor.roles.includes('ADMIN'))
    scope.push({ career: { isActive: true, administrators: user } });
  return scope;
}
