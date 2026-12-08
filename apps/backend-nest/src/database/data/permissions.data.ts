import { Permission } from 'src/entities/permissions/permissions.entity';
import { DeepPartial } from 'typeorm';

export const permissionsData: DeepPartial<Permission>[] = [
  { name: 'academic-scope.read', description: 'Read scoped academic records' },
  {
    name: 'academic-scope.manage-member',
    description: 'Update academic identity in the assigned career',
  },
  {
    name: 'academic-scope.revoke-session',
    description: 'Revoke a non-privileged session in the assigned career',
  },
  {
    name: 'academic-scope.manage-course',
    description: 'Manage courses exclusive to the assigned career',
  },
  { name: 'academic-scope.assign-admin', description: 'Assign an administrator to a career' },
  {
    name: 'academic-scope.manage-enrollment',
    description: 'Manage enrollments in the assigned career',
  },
  { name: 'faculty.update', description: 'Update a faculty' },
  { name: 'user.reset-password', description: 'Start administrative password recovery' },
  { name: 'audit-log.read', description: 'Read authorized audit history' },
  { name: 'attendance.qr.get', description: 'Get QR code for own open attendance session' },
  {
    name: 'attendance.qr.check-in',
    description: 'Register and consult own QR attendance, including mandatory QR plus geolocation',
  },
  {
    name: 'user.get-all',
    description: 'Get all users',
  },
  {
    name: 'user.create',
    description: 'Create users',
  },
  {
    name: 'user.get-one-by-email',
    description: 'Get one user by email',
  },
  {
    name: 'user.get-one-by-username',
    description: 'Get one user by username',
  },
  {
    name: 'user.get-one-by-id',
    description: 'Get one user by id',
  },
  {
    name: 'user.assign-roles',
    description: 'Assign roles to a user',
  },
  {
    name: 'user.delete',
    description: 'Delete an user',
  },
  {
    name: 'user.reactivate',
    description: 'Reactivate an user',
  },
  {
    name: 'user.update',
  },

  {
    name: 'sessions.get-all',
    description: 'Get all sessions',
  },
  {
    name: 'sessions.revoke-one',
    description: 'Revoke a specific session',
  },
  {
    name: 'sessions.revoke-all',
    description: 'Revoke all sessions for a user',
  },

  {
    name: 'permission.get-all',
    description: 'Get all permissions',
  },
  {
    name: 'permission.create',
    description: 'Create permissions',
  },
  {
    name: 'permission.get-one-by-name',
    description: 'Get one permission by name',
  },
  {
    name: 'permission.get-one-by-id',
    description: 'Get one permission by id',
  },
  {
    name: 'permission.delete',
    description: 'Delete a permission',
  },
  {
    name: 'permission.reactivate',
    description: 'Reactivate a permission',
  },
  {
    name: 'permission.update',
  },

  {
    name: 'role.get-all',
    description: 'Get all roles',
  },
  {
    name: 'role.create',
    description: 'Create roles',
  },
  {
    name: 'role.get-one-by-name',
    description: 'Get one role by name',
  },
  {
    name: 'role.get-one-by-id',
    description: 'Get one role by id',
  },
  {
    name: 'role.assign-permissions',
    description: 'Assign permissions to a role',
  },
  {
    name: 'role.update',
    description: 'Update roles',
  },
  {
    name: 'role.delete',
    description: 'Delete a role',
  },
  {
    name: 'role.reactivate',
    description: 'Reactivate a role',
  },

  {
    name: 'course.create',
    description: 'Create courses',
  },
  {
    name: 'course.get-all',
    description: 'Get all courses',
  },
  {
    name: 'course.get-one-by-name',
    description: 'Get one course by name',
  },
  {
    name: 'course.get-one-by-id',
    description: 'Get one course by id',
  },
  {
    name: 'course.delete',
    description: 'Delete a course',
  },
  {
    name: 'course.reactivate',
    description: 'Reactivate a course',
  },
  {
    name: 'course.update',
  },

  {
    name: 'faculty.get-all',
    description: 'Get all faculties',
  },
  {
    name: 'faculty.create',
    description: 'Create faculties',
  },
  {
    name: 'faculty.get-one-by-name',
    description: 'Get one faculty by name',
  },
  {
    name: 'faculty.get-one-by-id',
    description: 'Get one faculty by id',
  },
  {
    name: 'faculty.delete',
    description: 'Delete a faculty',
  },
  {
    name: 'faculty.reactivate',
    description: 'Reactivate a faculty',
  },

  {
    name: 'career.get-all',
    description: 'Get all careers',
  },
  {
    name: 'career.create',
    description: 'Create careers',
  },
  {
    name: 'career.get-one-by-name',
    description: 'Get one career by name',
  },
  {
    name: 'career.get-one-by-id',
    description: 'Get one career by id',
  },
  {
    name: 'career.delete',
    description: 'Delete a career',
  },
  {
    name: 'career.reactivate',
    description: 'Reactivate a career',
  },
  {
    name: 'career.update',
  },

  {
    name: 'grade-item.get-all',
    description: 'Get all grade items',
  },
  {
    name: 'grade-item.create',
    description: 'Create grade items',
  },
  {
    name: 'grade-item.get-one-by-name',
    description: 'Get one grade item by name',
  },
  {
    name: 'grade-item.get-one-by-id',
    description: 'Get one grade item by id',
  },
  {
    name: 'grade-item.delete',
    description: 'Delete a grade item',
  },
  {
    name: 'grade-item.reactivate',
    description: 'Reactivate a grade item',
  },
  {
    name: 'grade-item.update',
  },

  {
    name: 'grade-scheme.get-all',
    description: 'Get all grade schemes',
  },
  {
    name: 'grade-scheme.create',
    description: 'Create grade schemes',
  },
  {
    name: 'grade-scheme.get-one-by-name',
    description: 'Get one grade scheme by name',
  },
  {
    name: 'grade-scheme.get-one-by-id',
    description: 'Get one grade scheme by id',
  },
  {
    name: 'grade-scheme.update',
    description: 'Update a grade scheme by id',
  },
  {
    name: 'grade-scheme.delete',
    description: 'Delete a grade scheme',
  },
  {
    name: 'grade-scheme.reactivate',
    description: 'Reactivate a grade scheme',
  },
  {
    name: 'assistant-grade-scheme.delete',
  },
  {
    name: 'assistant-grade-scheme.reactivate',
  },

  {
    name: 'semester.get-all',
    description: 'Get all grade schemes',
  },
  {
    name: 'semester.create',
    description: 'Create semesters',
  },
  {
    name: 'semester.get-current-semester',
    description: 'Get current semester',
  },
  {
    name: 'semester.get-one-by-id',
    description: 'Get one semester by id',
  },
  {
    name: 'semester.delete',
    description: 'Delete a semester',
  },
  {
    name: 'semester.reactivate',
    description: 'Reactivate a semester',
  },
  {
    name: 'semester.update',
  },

  {
    name: 'enrollment.get-all',
    description: 'Get all enrollments',
  },
  {
    name: 'enrollment.create',
    description: 'Create an enrollment',
  },
  {
    name: 'enrollment.get-my-enrollments',
    description: 'Get an user enrollments',
  },
  {
    name: 'enrollment.get-my-enrollment',
    description: 'Get own enrollments',
  },
  {
    name: 'enrollment.get-managed-enrollment',
    description: 'Get managed enrollments',
  },
  {
    name: 'enrollment.get-students-by-enrollment',
    description: 'Get sutdents by enrollment',
  },
  {
    name: 'enrollment.get-one-by-id',
  },
  {
    name: 'enrollment.update',
  },
  {
    name: 'enrollment.delete',
  },
  {
    name: 'enrollment.reactivate',
  },

  {
    name: 'grade.create',
    description: 'Create grades',
  },
  {
    name: 'grade.get-by-enrollment',
    description: 'Get grades by enrollment',
  },
  {
    name: 'grade.get-one',
    description: 'Get one grade',
  },
  {
    name: 'grade.update',
    description: 'Update a grade by id',
  },
  {
    name: 'grade.remove',
    description: 'Remove a grade by id',
  },

  {
    name: 'activity.get-all',
  },
  {
    name: 'activity.create',
  },
  {
    name: 'activity.get-by-grade-scheme-detail',
  },
  {
    name: 'activity.update',
  },
  {
    name: 'activity.delete',
  },
  {
    name: 'activity.reactivate',
  },

  {
    name: 'assistant-grade-scheme.get-one',
  },
  {
    name: 'assistant-grade-scheme.create',
  },
  {
    name: 'assistant-grade-scheme.update',
  },

  {
    name: 'attendance.session.create',
    description: 'Create attendance sessions',
  },
  {
    name: 'attendance.session.get-by-enrollment',
    description: 'Get attendance sessions by enrollment',
  },
  {
    name: 'attendance.session.get-one',
    description: 'Get an attendance session',
  },
  {
    name: 'attendance.check-in',
    description: 'Register own attendance in an open geolocation session',
  },
  {
    name: 'attendance.save',
    description: 'Save student attendance',
  },
  {
    name: 'attendance.student.get',
    description: 'Get student attendance',
  },
  {
    name: 'attendance.session.update',
  },
  {
    name: 'attendance.session.delete',
  },
  {
    name: 'attendance.delete',
  },
];
