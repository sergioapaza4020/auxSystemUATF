import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { recordAdministrativeChange } from '../audit/administrative-audit';
import { requireAdministrativeCareer } from '@common/utils/career-administration-scope';
import type { CourseCreateDto } from 'src/dtos/courses/courses.dto';
import type { CourseUpdateDto } from 'src/dtos/courses/courses-update.dto';
import { CoursesService } from 'src/services/courses/courses.service';
import { DataSource, ILike, In, IsNull, Raw, type FindOptionsWhere } from 'typeorm';
import { CourseRelations } from '@common/enums/courseRelations';
import { courseAcademicScope } from '@common/utils/academic-role-scope';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import type { CourseQueryDto } from 'src/dtos/courses/course-query.dto';
import { Course } from 'src/entities/courses/courses.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { Grade } from 'src/entities/grades/grades.entity';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { AcademicReportDraft } from 'src/entities/reports/academic-report-draft.entity';
import { Career } from 'src/entities/careers/careers.entity';
import { User } from 'src/entities/users/users.entity';

export enum AcademicRecords {
  Enrollments = 'enrollments',
  Grades = 'grades',
  Attendance = 'attendance',
  Reports = 'reports',
}

@Injectable()
export class AcademicScopeService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly courseService: CoursesService,
    private readonly audit: AuditService,
  ) {}

  async courses(actor: JwtPayload, query: CourseQueryDto) {
    const { page = 1, limit = 20 } = query;
    const scope = courseAcademicScope(actor);
    const search = query.search?.trim();
    const where = scope.flatMap((filter) =>
      search
        ? [
            { ...filter, isActive: true, name: ILike(`%${search}%`) },
            { ...filter, isActive: true, code: ILike(`%${search}%`) },
          ]
        : [{ ...filter, isActive: true }],
    );
    const [data, total]: readonly [Course[], number] = where.length
      ? await this.dataSource.getRepository(Course).findAndCount({
          where,
          select: { idCourse: true, code: true, name: true, group: true },
          order: { code: 'ASC', idCourse: 'ASC' },
          skip: (page - 1) * limit,
          take: limit,
        })
      : ([[], 0] as const);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async course(actor: JwtPayload, idCourse: number) {
    const where = courseAcademicScope(actor).map((filter) => ({
      ...filter,
      isActive: true,
      idCourse,
    }));
    const course =
      where.length &&
      (await this.dataSource.getRepository(Course).findOne({
        where,
        select: { idCourse: true, code: true, name: true, group: true },
      }));
    if (!course) throw new NotFoundException('Materia no encontrada.');
    return course;
  }

  async careers(actor: JwtPayload) {
    const user = { idUser: actor.idUser, isActive: true };
    const where: FindOptionsWhere<Career>[] = [];
    if (actor.roles.includes('SUPERADMIN')) where.push({ isActive: true });
    if (actor.roles.includes('DIRECTOR')) where.push({ isActive: true, director: user });
    if (actor.roles.includes('DEAN'))
      where.push({ isActive: true, faculty: { isActive: true, dean: user } });
    if (actor.roles.includes('ADMIN')) where.push({ isActive: true, administrators: user });
    return where.length
      ? this.dataSource.getRepository(Career).find({
          where,
          select: { idCareer: true, name: true },
          order: { name: 'ASC' },
        })
      : [];
  }

  private enrollmentScope(actor: JwtPayload, idCourse: number): FindOptionsWhere<Enrollment>[] {
    const roles = actor.roles.includes('SUPERADMIN') ? ['SUPERADMIN'] : actor.roles;
    return roles.flatMap((role) =>
      courseAcademicScope({ ...actor, roles: [role] }).map((course) => {
        const filter: FindOptionsWhere<Enrollment> = {
          course: { ...course, idCourse, isActive: true },
          isActive: true,
          user: { isActive: true },
        };
        if (role === 'TEACHER' && course.enrollments) {
          // A teacher assignment recorded as an enrollment is limited to its semester.
          filter.semester = {
            idSemester: Raw(
              (semester) => `EXISTS (
              SELECT 1 FROM enrollments teaching
              WHERE teaching.id_user = :scopeTeacher AND teaching.id_course = :scopeCourse
                AND teaching.id_semester = ${semester} AND teaching.role = 'TEACHER'
                AND teaching.is_active AND teaching.deleted_at IS NULL
            )`,
              { scopeTeacher: actor.idUser, scopeCourse: idCourse },
            ),
          };
        }
        // Institutional readers of a shared subject see the participant's career only where they have authority.
        const career = (course.career ?? {}) as FindOptionsWhere<Career>;
        if (role === 'ADMIN' || role === 'DIRECTOR' || role === 'DEAN') {
          return { ...filter, user: { isActive: true, careers: career } };
        }
        return filter;
      }),
    );
  }

  async records(actor: JwtPayload, idCourse: number, kind: AcademicRecords, query: CourseQueryDto) {
    await this.course(actor, idCourse);
    const { page = 1, limit = 20 } = query;
    const paging = { skip: (page - 1) * limit, take: limit };
    const scope = this.enrollmentScope(actor, idCourse);
    const students = scope.map((enrollment) => ({ ...enrollment, role: CourseRelations.STUDENT }));
    let result: [unknown[], number];
    switch (kind) {
      case AcademicRecords.Enrollments:
        result = await this.dataSource.getRepository(Enrollment).findAndCount({
          ...paging,
          where: scope.map((where) => ({
            ...where,
            role: In([CourseRelations.STUDENT, CourseRelations.ASSISTANT]),
          })),
          relations: { user: true, semester: true },
          select: {
            idEnrollment: true,
            role: true,
            user: { idUser: true, name: true, lastname: true },
            semester: { idSemester: true, period: true, year: true },
          },
          order: { idEnrollment: 'ASC' },
        });
        break;
      case AcademicRecords.Grades:
        result = await this.dataSource.getRepository(Grade).findAndCount({
          ...paging,
          where: students.map((enrollment) => ({ enrollment })),
          relations: {
            enrollment: { user: true },
            gradeSchemeDetail: { gradeItem: true },
            activity: true,
          },
          select: {
            idGrade: true,
            score: true,
            enrollment: { idEnrollment: true, user: { name: true, lastname: true } },
            gradeSchemeDetail: { idGradeSchemeDetail: true, gradeItem: { name: true } },
            activity: { idActivity: true, name: true },
          },
          order: { idGrade: 'ASC' },
        });
        break;
      case AcademicRecords.Attendance:
        result = await this.dataSource.getRepository(Attendance).findAndCount({
          ...paging,
          where: students.map((enrollment) => ({
            enrollment,
            attendanceSession: {
              cancelledAt: IsNull(),
              assistantEnrollment: { course: { idCourse }, role: CourseRelations.ASSISTANT },
            },
          })),
          relations: { enrollment: { user: true }, attendanceSession: true },
          select: {
            idAttendance: true,
            status: true,
            attendanceSession: { idAttendanceSession: true, date: true },
            enrollment: { idEnrollment: true, user: { name: true, lastname: true } },
          },
          order: { idAttendance: 'ASC' },
        });
        break;
      case AcademicRecords.Reports: {
        const [drafts, total] = await this.dataSource
          .getRepository(AcademicReportDraft)
          .findAndCount({
            ...paging,
            where: scope.map((enrollment) => ({
              courseId: idCourse,
              enrollment: { ...enrollment, role: CourseRelations.ASSISTANT },
            })),
            select: {
              id: true,
              enrollmentId: true,
              semesterId: true,
              version: true,
              updatedAt: true,
            },
            order: { id: 'ASC' },
          });
        result = [
          drafts.map(({ id, enrollmentId, semesterId, version, updatedAt }) => ({
            id,
            enrollmentId,
            semesterId,
            version,
            updatedAt,
          })),
          total,
        ];
        break;
      }
    }
    const [data, total] = result;
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async createCourse(actor: JwtPayload, dto: CourseCreateDto) {
    return this.dataSource.transaction('SERIALIZABLE', async (manager) => {
      const idCareer = await requireAdministrativeCareer(manager, actor);
      const course = await this.courseService.create({ ...dto }, actor.idUser, manager);
      await manager
        .createQueryBuilder()
        .relation(Career, 'courses')
        .of(idCareer)
        .add(course.idCourse);
      return course;
    });
  }

  async updateCourse(actor: JwtPayload, idCourse: number, dto: CourseUpdateDto) {
    return this.dataSource.transaction('SERIALIZABLE', async (manager) => {
      const idCareer = await requireAdministrativeCareer(manager, actor);
      const repository = manager.getRepository(Course);
      const locked = await repository.findOne({
        where: { idCourse },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Materia no encontrada.');
      const course = await repository.findOne({ where: { idCourse }, relations: { career: true } });
      if (course?.career.length !== 1 || course.career[0].idCareer !== idCareer)
        throw new NotFoundException('Materia no encontrada.');
      return this.courseService.update(idCourse, { ...dto }, manager);
    });
  }

  async assignAdminCareer(actor: JwtPayload, idUser: number, idCareer: number) {
    if (!actor.roles.includes('SUPERADMIN')) throw new ForbiddenException();
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const locked = await users.findOne({
        where: { idUser, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Administrador no disponible.');
      const user = await users.findOne({
        where: { idUser, isActive: true, roles: { name: 'ADMIN', isActive: true } },
        relations: { adminCareer: true },
      });
      const career = await manager.getRepository(Career).findOne({
        where: { idCareer, isActive: true },
        select: { idCareer: true },
      });
      if (!user || !career) throw new NotFoundException('Administrador o carrera no disponibles.');
      const previousCareer = user.adminCareer?.idCareer ?? null;
      if (previousCareer !== idCareer) {
        await users.update(idUser, { adminCareer: career });
        await recordAdministrativeChange(this.audit, manager, actor.idUser, {
          entityType: 'USER',
          entityId: idUser,
          action: 'UPDATE',
          before: { adminCareerId: previousCareer },
          after: { adminCareerId: idCareer },
          context: { careerId: idCareer },
        });
      }
      return { idUser, idCareer };
    });
  }
}
