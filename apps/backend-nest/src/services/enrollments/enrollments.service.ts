import { AuditService } from '../audit/audit.service';
import { recordAdministrativeChange } from '../audit/administrative-audit';
import { academicAttendanceCounts } from '@common/utils/attendance-academic-counts';
import { activeCriteria } from '@repo/grade-calculations';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import {
  assertManagedEnrollment,
  requireAdministrativeCareer,
} from '@common/utils/career-administration-scope';
import { StudentRosterQueryDto } from 'src/dtos/enrollments/student-roster-query.dto';
import { getStudentRosterPage } from '@common/utils/student-roster';
import {
  averageScores,
  criterionScore,
  isAttendanceCriterion,
  totalScore,
  weightedScore,
} from '@repo/grade-calculations';
import { attendanceSummary } from '@common/utils/attendance-summary';
import type {
  IndividualStudentGradeSummaryDto,
  StudentGradeSummaryDto,
} from 'src/dtos/enrollments/student-grade-summary.dto';
import { Activity } from 'src/entities/activities/activity.entity';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { EnrollmentQueryDto } from 'src/dtos/enrollments/enrollment-query.dto';
import { withActiveActivities } from '@common/utils/active-activities';
import { statusFilter } from '@common/utils/status-filter';
import { Grade } from 'src/entities/grades/grades.entity';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { GradeScheme } from 'src/entities/grade-schemes/grade-schemes.entity';
import { EnrollmentUpdateDto } from 'src/dtos/enrollments/enrollments-update.dto';
import { CourseRelations } from '@common/enums/courseRelations';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EnrollmentCreateDto } from 'src/dtos/enrollments/enrollments.dto';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { EntityManager, In, Repository } from 'typeorm';
import { SemestersService } from '../semesters/semesters.service';
import { UsersService } from '../users/users.service';
import { CoursesService } from '../courses/courses.service';
import { SemesterNumber } from '@common/enums/semesterNumber';

function enrollmentAuditState(enrollment: Enrollment) {
  return {
    userId: enrollment.user?.idUser,
    courseId: enrollment.course?.idCourse,
    semesterId: enrollment.semester?.idSemester,
    group: enrollment.course?.group,
    academicRole: enrollment.role,
    isActive: enrollment.isActive,
  };
}

@Injectable()
export class EnrollmentsService {
  constructor(
    @InjectRepository(Enrollment) private readonly enrollmentRepository: Repository<Enrollment>,
    private readonly usersService: UsersService,
    private readonly semestersService: SemestersService,
    private readonly coursesService: CoursesService,
    private readonly audit: AuditService = new AuditService(),
  ) {}

  async getAll(status: RecordStatus = RecordStatus.ACTIVE): Promise<Enrollment[]> {
    return this.enrollmentRepository.find({
      where: statusFilter(status),
      relations: {
        semester: true,
        course: true,
        user: true,
      },
    });
  }

  private async resolveEnrollment(dto: EnrollmentCreateDto, manager?: EntityManager) {
    dto.semester = dto.semester.toUpperCase();
    if (!/^(I|II)-\d{4}$/.test(dto.semester))
      throw new BadRequestException('Formato de semestre inválido');
    dto.courseCode = dto.courseCode.toUpperCase();

    const user = await this.usersService.getOneByUsername(dto.username, manager);
    if (!user) throw new NotFoundException('Estudiante no encontrado o inactivo');

    const separatorIdx = dto.semester.indexOf('-');
    const period: SemesterNumber =
      dto.semester.substring(0, separatorIdx) === 'I' ? SemesterNumber.I : SemesterNumber.II;
    const year: number = Number(dto.semester.substring(separatorIdx + 1, dto.semester.length));
    const semester = await this.semestersService.getOneByPeriodYear(period, year, manager);
    if (!semester) throw new NotFoundException('Semestre no encontrado o inactivo');

    const course = await this.coursesService.getOneByCode(dto.courseCode, manager);
    if (!course) throw new NotFoundException('No encontramos una materia activa con esos datos.');

    const hasRequiredRole = user.roles.some((role) => (role.name as CourseRelations) === dto.role);
    if (!hasRequiredRole)
      throw new BadRequestException(
        `El usuario ${dto.username} no tiene el rol necesario (${dto.role}) para esta inscripción`,
      );

    return { user, semester, course, role: dto.role };
  }

  async getPage(query: EnrollmentQueryDto) {
    const { page = 1, limit = 20 } = query;
    const qb = this.enrollmentRepository
      .createQueryBuilder('enrollment')
      .leftJoinAndSelect('enrollment.user', 'user')
      .leftJoinAndSelect('enrollment.course', 'course')
      .leftJoinAndSelect('enrollment.semester', 'semester')
      .where(statusFilter(query.status));
    if (query.search?.trim())
      qb.andWhere(
        '(user.name ILIKE :search OR user.lastname ILIKE :search OR user.username ILIKE :search OR user.ci ILIKE :search OR user.ru ILIKE :search OR course.code ILIKE :search OR course.name ILIKE :search)',
        { search: `%${query.search.trim()}%` },
      );
    if (query.courseId) qb.andWhere('course.idCourse = :courseId', { courseId: query.courseId });
    if (query.semesterId)
      qb.andWhere('semester.idSemester = :semesterId', { semesterId: query.semesterId });
    if (query.role) qb.andWhere('enrollment.role = :role', { role: query.role });
    const [data, total] = await qb
      .orderBy('enrollment.idEnrollment', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(dto: EnrollmentCreateDto, actorId?: number, administrator?: JwtPayload) {
    return this.enrollmentRepository.manager.transaction(async (manager) => {
      const idCareer = administrator
        ? await requireAdministrativeCareer(manager, administrator)
        : undefined;
      const repository = manager.getRepository(Enrollment);
      const data = await this.resolveEnrollment(
        { ...dto },
        actorId === undefined ? undefined : manager,
      );
      if (idCareer !== undefined) await assertManagedEnrollment(manager, idCareer, data);
      const existing = await repository.findOne({
        where: {
          user: { idUser: data.user.idUser },
          semester: { idSemester: data.semester.idSemester },
          course: { idCourse: data.course.idCourse },
        },
      });
      if (existing)
        throw new ConflictException(
          'El usuario ya está matriculado en esta materia durante este semestre',
        );
      const saved = await repository.save(repository.create(data));
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ENROLLMENT',
          entityId: saved.idEnrollment,
          action: 'CREATE',
          before: null,
          after: enrollmentAuditState(saved),
          context: {
            courseId: saved.course.idCourse,
            semesterId: saved.semester.idSemester,
            enrollmentId: saved.idEnrollment,
            ...(typeof saved.course.group === 'number' ? { group: saved.course.group } : {}),
          },
        });
      return saved;
    });
  }

  async getOneById(idEnrollment: number, ownerId?: number) {
    const enrollment = await this.enrollmentRepository.findOne({
      where: {
        idEnrollment,
        isActive: true,
        ...(ownerId !== undefined && { user: { idUser: ownerId } }),
      },
      relations: { user: true, semester: true, course: true },
    });
    if (!enrollment) throw new NotFoundException('Matrícula no encontrada');
    return enrollment;
  }

  async update(
    idEnrollment: number,
    dto: EnrollmentUpdateDto,
    actorId?: number,
    administrator?: JwtPayload,
  ) {
    return this.enrollmentRepository.manager.transaction(async (manager) => {
      const idCareer = administrator
        ? await requireAdministrativeCareer(manager, administrator)
        : undefined;
      const repository = manager.getRepository(Enrollment);
      const locked = await repository.findOne({
        where: { idEnrollment, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('No encontramos la matrícula solicitada.');
      const enrollment = await repository.findOneOrFail({
        where: { idEnrollment },
        relations: { user: true, course: true, semester: true },
      });
      if (idCareer !== undefined) await assertManagedEnrollment(manager, idCareer, enrollment);
      const before = enrollmentAuditState(enrollment);
      const data = await this.resolveEnrollment(
        {
          username: dto.username ?? enrollment.user.username,
          semester:
            dto.semester ??
            `${enrollment.semester.period === SemesterNumber.I ? 'I' : 'II'}-${enrollment.semester.year}`,
          courseCode: dto.courseCode ?? enrollment.course.code,
          role: dto.role ?? enrollment.role,
        },
        actorId === undefined ? undefined : manager,
      );
      if (idCareer !== undefined) await assertManagedEnrollment(manager, idCareer, data);
      const duplicate = await repository.findOne({
        where: {
          user: { idUser: data.user.idUser },
          semester: { idSemester: data.semester.idSemester },
          course: { idCourse: data.course.idCourse },
        },
      });
      if (duplicate && duplicate.idEnrollment !== idEnrollment)
        throw new ConflictException('La matrícula ya existe');
      const changesIdentity =
        enrollment.user.idUser !== data.user.idUser ||
        enrollment.course.idCourse !== data.course.idCourse ||
        enrollment.semester.idSemester !== data.semester.idSemester ||
        enrollment.role !== data.role;
      if (changesIdentity) {
        const records = [
          await manager.getRepository(Grade).countBy({ enrollment: { idEnrollment } }),
          await manager.getRepository(Attendance).countBy({ enrollment: { idEnrollment } }),
          await manager
            .getRepository(AttendanceSession)
            .countBy({ assistantEnrollment: { idEnrollment } }),
          await manager
            .getRepository(GradeScheme)
            .countBy({ assistantEnrollment: { idEnrollment } }),
        ];
        if (records.some((count) => count > 0)) {
          throw new ConflictException(
            'No se puede reasignar una matrícula con notas, asistencias o configuraciones registradas',
          );
        }
      }
      repository.merge(enrollment, data);
      const saved = await repository.save(enrollment);

      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ENROLLMENT',
          entityId: saved.idEnrollment,
          action: 'UPDATE',
          before: before,
          after: enrollmentAuditState(saved),
          context: {
            courseId: saved.course.idCourse,
            semesterId: saved.semester.idSemester,
            enrollmentId: saved.idEnrollment,
            ...(typeof saved.course.group === 'number' ? { group: saved.course.group } : {}),
          },
        });
      return saved;
    });
  }

  async delete(idEnrollment: number, actorId?: number, administrator?: JwtPayload) {
    return this.enrollmentRepository.manager.transaction(async (manager) => {
      const idCareer = administrator
        ? await requireAdministrativeCareer(manager, administrator)
        : undefined;
      const repository = manager.getRepository(Enrollment);
      if (actorId !== undefined)
        await repository.findOne({ where: { idEnrollment }, lock: { mode: 'pessimistic_write' } });
      const enrollment = await repository.findOne({
        where: { idEnrollment, isActive: true },
        relations: { user: true, semester: true, course: true },
      });
      if (!enrollment) throw new NotFoundException('Matrícula no encontrada');
      if (idCareer !== undefined) await assertManagedEnrollment(manager, idCareer, enrollment);
      const before = enrollmentAuditState(enrollment);
      enrollment.isActive = false;
      const saved = await repository.save(enrollment);
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ENROLLMENT',
          entityId: saved.idEnrollment,
          action: 'UPDATE',
          before: before,
          after: enrollmentAuditState(saved),
          context: {
            courseId: saved.course.idCourse,
            semesterId: saved.semester.idSemester,
            enrollmentId: saved.idEnrollment,
            ...(typeof saved.course.group === 'number' ? { group: saved.course.group } : {}),
          },
        });
      return saved;
    });
  }

  async reactivate(idEnrollment: number, actorId?: number, administrator?: JwtPayload) {
    return this.enrollmentRepository.manager.transaction(async (manager) => {
      const idCareer = administrator
        ? await requireAdministrativeCareer(manager, administrator)
        : undefined;
      const repository = manager.getRepository(Enrollment);
      if (actorId !== undefined)
        await repository.findOne({ where: { idEnrollment }, lock: { mode: 'pessimistic_write' } });
      const enrollment = await repository.findOne({
        where: { idEnrollment, isActive: false },
        relations: { user: true, semester: true, course: true },
      });
      if (!enrollment) throw new NotFoundException('Matrícula inactiva no encontrada');
      if (idCareer !== undefined) await assertManagedEnrollment(manager, idCareer, enrollment);
      await this.resolveEnrollment(
        {
          username: enrollment.user.username,
          semester: `${enrollment.semester.period === SemesterNumber.I ? 'I' : 'II'}-${enrollment.semester.year}`,
          courseCode: enrollment.course.code,
          role: enrollment.role,
        },
        actorId === undefined ? undefined : manager,
      );
      const before = enrollmentAuditState(enrollment);
      enrollment.isActive = true;
      const saved = await repository.save(enrollment);
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ENROLLMENT',
          entityId: saved.idEnrollment,
          action: 'UPDATE',
          before: before,
          after: enrollmentAuditState(saved),
          context: {
            courseId: saved.course.idCourse,
            semesterId: saved.semester.idSemester,
            enrollmentId: saved.idEnrollment,
            ...(typeof saved.course.group === 'number' ? { group: saved.course.group } : {}),
          },
        });
      return saved;
    });
  }

  async getUserEnrollments(idUser: number, current = false) {
    const user = await this.usersService.getOneById(idUser);
    if (!user) throw new NotFoundException('Usuario no encontrado');

    if (current) {
      let semester: { idSemester: number };
      try {
        semester = await this.semestersService.getCurrentSemester();
      } catch (error) {
        if (error instanceof NotFoundException) return [];
        throw error;
      }
      return this.enrollmentRepository.find({
        where: {
          user: { idUser },
          isActive: true,
          role: In([CourseRelations.STUDENT, CourseRelations.ASSISTANT]),
          course: { isActive: true },
          semester: { idSemester: semester.idSemester },
        },
        relations: { course: true, semester: true },
        select: {
          idEnrollment: true,
          role: true,
          isActive: true,
          course: { idCourse: true, code: true, name: true, group: true, isActive: true },
          semester: {
            idSemester: true,
            year: true,
            period: true,
            startDate: true,
            endDate: true,
            isActive: true,
          },
        },
        order: { course: { name: 'ASC', code: 'ASC' }, idEnrollment: 'ASC' },
      });
    }

    const enrollments = await this.enrollmentRepository.find({
      where: [
        {
          user: {
            idUser: user.idUser,
          },
          isActive: true,
          role: CourseRelations.STUDENT,
        },
        {
          user: {
            idUser: user.idUser,
          },
          isActive: true,
          role: CourseRelations.ASSISTANT,
        },
      ],
      relations: {
        user: true,
        semester: true,
        course: {
          gradeScheme: {
            details: {
              gradeItem: true,
              activities: true,
            },
          },
        },
      },
      order: {
        course: {
          code: 'ASC',
        },
      },
    });

    for (const enrollment of enrollments) {
      withActiveActivities(enrollment.course.gradeScheme);
    }
    return enrollments;
  }

  async getMyEnrollment(idUser: number, idEnrollment: number) {
    const enrollment = await this.enrollmentRepository.findOne({
      where: {
        idEnrollment,
        user: {
          idUser,
        },
        isActive: true,
        role: In([CourseRelations.STUDENT, CourseRelations.ASSISTANT]),
      },
      relations: {
        user: true,
        semester: true,
        course: {
          gradeScheme: {
            details: {
              gradeItem: true,
              activities: true,
            },
          },
        },
      },
    });

    if (!enrollment) {
      throw new NotFoundException('La matrícula no existe o no pertenece al usuario');
    }

    withActiveActivities(enrollment.course.gradeScheme);
    if (enrollment.role !== CourseRelations.ASSISTANT) return enrollment;

    const scheme = await this.enrollmentRepository.manager.getRepository(GradeScheme).findOne({
      where: { assistantEnrollment: { idEnrollment } },
      select: { idGradeScheme: true, attendanceEnabled: true },
    });
    return { ...enrollment, attendanceEnabled: scheme?.attendanceEnabled ?? true };
  }

  async getManagedEnrollment(
    idAssistant: number,
    idEnrollment: number,
    includeCourseScheme = true,
    manager?: EntityManager,
  ) {
    const repository = manager?.getRepository(Enrollment) ?? this.enrollmentRepository;
    const enrollment = await this.verifyAssistantAccess(idAssistant, idEnrollment, repository);

    const fullEnrollment = await repository.findOne({
      where: {
        idEnrollment: enrollment.idEnrollment,
        isActive: true,
      },
      relations: {
        user: true,
        semester: true,
        course: includeCourseScheme
          ? { gradeScheme: { details: { gradeItem: true, activities: true } } }
          : true,
      },
    });

    if (!fullEnrollment) {
      throw new NotFoundException('La matrícula del estudiante no existe');
    }

    withActiveActivities(fullEnrollment.course.gradeScheme);
    return fullEnrollment;
  }

  async getAssistantEnrollment(
    idAssistant: number,
    idEnrollment: number,
    manager: EntityManager = this.enrollmentRepository.manager,
  ) {
    const enrollment = await manager.getRepository(Enrollment).findOne({
      where: {
        idEnrollment,
        isActive: true,
        role: CourseRelations.ASSISTANT,
      },
      relations: {
        course: true,
        semester: true,
        user: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Matriculación de auxiliar no encontrada');
    }

    if (enrollment.user.idUser !== idAssistant) {
      throw new ForbiddenException('No tienes permisos para gestionar esta materia');
    }

    return enrollment;
  }

  async getStudentsPage(idAssistant: number, idEnrollment: number, query: StudentRosterQueryDto) {
    const assistant = await this.getAssistantEnrollment(idAssistant, idEnrollment);
    return getStudentRosterPage(this.enrollmentRepository, assistant, query);
  }

  async getIndividualStudentGradeSummary(
    idAssistant: number,
    idEnrollment: number,
    studentEnrollmentId: number,
  ): Promise<IndividualStudentGradeSummaryDto> {
    const assistant = await this.getAssistantEnrollment(idAssistant, idEnrollment);
    const student = await this.enrollmentRepository.findOne({
      where: {
        idEnrollment: studentEnrollmentId,
        course: { idCourse: assistant.course.idCourse },
        semester: { idSemester: assistant.semester.idSemester },
        role: CourseRelations.STUDENT,
        isActive: true,
      },
      select: { idEnrollment: true },
    });
    if (!student) throw new NotFoundException('No se encontró al estudiante en esta materia.');
    const summary = await this.getStudentGradeSummary(idAssistant, idEnrollment, [student]);
    return { scheme: summary.scheme, student: summary.students[0] };
  }

  async getStudentGradeSummaryPage(
    idAssistant: number,
    idEnrollment: number,
    query: StudentRosterQueryDto,
  ) {
    const roster = await this.getStudentsPage(idAssistant, idEnrollment, query);
    const summary = await this.getStudentGradeSummary(idAssistant, idEnrollment, roster.data);
    return { data: { ...summary, roster: roster.data }, meta: roster.meta };
  }

  async getStudentsByEnrollment(idAssistant: number, idEnrollment: number) {
    const enrollment = await this.getAssistantEnrollment(idAssistant, idEnrollment);

    const students = await this.enrollmentRepository.find({
      where: {
        course: {
          idCourse: enrollment.course.idCourse,
        },
        semester: {
          idSemester: enrollment.semester.idSemester,
        },
        isActive: true,
        role: CourseRelations.STUDENT,
      },
      relations: {
        user: true,
      },
      order: {
        user: {
          lastname: 'ASC',
          name: 'ASC',
        },
        idEnrollment: 'ASC',
      },
    });

    return students;
  }

  async getStudentGradeSummary(
    idAssistant: number,
    idEnrollment: number,
    pageStudents?: Enrollment[],
    manager: EntityManager = this.enrollmentRepository.manager,
  ): Promise<StudentGradeSummaryDto> {
    // Reuse ownership, active enrollment, semester and student ordering checks.
    const students =
      pageStudents ?? (await this.getStudentsByEnrollment(idAssistant, idEnrollment));
    const scheme = await manager.getRepository(GradeScheme).findOne({
      where: { assistantEnrollment: { idEnrollment }, isActive: true },
      relations: { details: { gradeItem: true } },
    });
    if (!scheme)
      return {
        scheme: null,
        students: students.map((student) => ({
          idEnrollment: student.idEnrollment,
          details: [],
          totalRaw: null,
          assistantContribution: null,
        })),
      };
    const details = activeCriteria(scheme.details).sort(
      (a, b) => a.order - b.order || a.idGradeSchemeDetail - b.idGradeSchemeDetail,
    );
    const multiplier = Number(scheme.assistantPercentage ?? 100) / 100;
    const result: StudentGradeSummaryDto = {
      scheme: {
        idGradeScheme: scheme.idGradeScheme,
        assistantPercentage: Number(scheme.assistantPercentage ?? 100),
        details: details.map((detail) => ({
          idGradeSchemeDetail: detail.idGradeSchemeDetail,
          name: detail.gradeItem.name,
          percentage: Number(detail.percentage),
          maximumScore: weightedScore(100, Number(detail.percentage), multiplier) ?? 0,
          permissionWeight: Number(detail.permissionWeight ?? 1),
        })),
      },
      students: [],
    };
    if (!details.length || !students.length) {
      result.students = students.map((student) => ({
        idEnrollment: student.idEnrollment,
        details: [],
        totalRaw: null,
        assistantContribution: null,
      }));
      return result;
    }
    const studentIds = students.map((student) => student.idEnrollment);
    // Fixed number of grouped queries; no activity payloads or per-student SQL.
    const now = new Date();
    const readActivityCounts = () =>
      manager
        .getRepository(Activity)
        .createQueryBuilder('activity')
        .select('activity.id_grade_scheme_detail', 'detailId')
        .addSelect('COUNT(*)', 'count')
        .innerJoin('activity.gradeSchemeDetail', 'detail')
        .where('detail.id_grade_scheme = :schemeId', { schemeId: scheme.idGradeScheme })
        .andWhere('activity.deletedAt IS NULL')
        .andWhere('activity.isActive = true')
        .andWhere('activity.countsTowardGrade = true')
        .groupBy('activity.id_grade_scheme_detail')
        .getRawMany<{ detailId: number; count: string }>();
    const readGradeScores = () =>
      manager
        .getRepository(Grade)
        .createQueryBuilder('grade')
        .select('grade.id_enrollment', 'enrollmentId')
        .addSelect('grade.id_grade_scheme_detail', 'detailId')
        .addSelect(
          'SUM(grade.score) FILTER (WHERE grade.id_activity IS NOT NULL AND activity.counts_toward_grade = true)',
          'activityTotal',
        )
        .addSelect('MAX(grade.score) FILTER (WHERE grade.id_activity IS NULL)', 'directScore')
        .innerJoin('grade.gradeSchemeDetail', 'detail')
        .leftJoin('grade.activity', 'activity')
        .where('detail.id_grade_scheme = :schemeId', { schemeId: scheme.idGradeScheme })
        .andWhere('grade.id_enrollment IN (:...studentIds)', { studentIds })
        .andWhere(
          '(grade.id_activity IS NULL OR (activity.isActive = true AND activity.deletedAt IS NULL AND activity.id_grade_scheme_detail = grade.id_grade_scheme_detail))',
        )
        .groupBy('grade.id_enrollment')
        .addGroupBy('grade.id_grade_scheme_detail')
        .getRawMany<{
          enrollmentId: number;
          detailId: number;
          activityTotal: string | null;
          directScore: string | null;
        }>();
    const readAttendance = () =>
      academicAttendanceCounts(manager.getRepository(Attendance), idEnrollment, studentIds, now);
    // A transaction owns one connection. Default callers can still run the three queries in parallel.
    const [activityCounts, gradeScores, academic] = manager.queryRunner?.isTransactionActive
      ? ([await readActivityCounts(), await readGradeScores(), await readAttendance()] as const)
      : await Promise.all([readActivityCounts(), readGradeScores(), readAttendance()]);
    const counts = new Map(activityCounts.map((row) => [Number(row.detailId), Number(row.count)]));
    const scores = new Map(gradeScores.map((row) => [`${row.enrollmentId}:${row.detailId}`, row]));
    const sessions = academic[0]?.total ?? 0;
    const presentCounts = new Map(
      academic.map((row) => [
        Number(row.enrollmentId),
        { present: Number(row.present), excused: Number(row.excused ?? 0) },
      ]),
    );
    result.students = students.map((student) => {
      const studentDetails = details.map((detail) => {
        const grade = scores.get(`${student.idEnrollment}:${detail.idGradeSchemeDetail}`);
        const rawScore = criterionScore({
          attendance: isAttendanceCriterion(detail.gradeItem.name)
            ? {
                totalSessions: sessions,
                percentage: attendanceSummary(
                  presentCounts.get(student.idEnrollment)?.present ?? 0,
                  presentCounts.get(student.idEnrollment)?.excused ?? 0,
                  sessions,
                  Number(detail.permissionWeight ?? 1),
                ).percentage,
              }
            : undefined,
          activityCount: counts.get(detail.idGradeSchemeDetail) ?? 0,
          activityScore: averageScores(
            [grade?.activityTotal ?? null],
            counts.get(detail.idGradeSchemeDetail) ?? 0,
          ),
          directScore: grade?.directScore == null ? null : Number(grade.directScore),
        });
        return {
          idGradeSchemeDetail: detail.idGradeSchemeDetail,
          rawScore,
          weightedScore: weightedScore(rawScore, Number(detail.percentage), multiplier),
        };
      });
      const totalRaw = totalScore(
        studentDetails.map((detail, index) => ({
          score: detail.rawScore,
          percentage: Number(details[index].percentage),
        })),
      );
      return {
        idEnrollment: student.idEnrollment,
        details: studentDetails,
        totalRaw,
        assistantContribution: weightedScore(totalRaw, Number(scheme.assistantPercentage ?? 100)),
      };
    });
    return result;
  }

  private async verifyAssistantAccess(
    idAssistant: number,
    idEnrollment: number,
    repository = this.enrollmentRepository,
  ) {
    const enrollment = await repository.findOne({
      where: {
        idEnrollment,
        isActive: true,
        role: CourseRelations.STUDENT,
      },
      relations: {
        course: true,
        semester: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Matriculación del estudiante no encontrada');
    }

    const assistantEnrollment = await repository.findOne({
      where: {
        user: { idUser: idAssistant },
        course: {
          idCourse: enrollment.course.idCourse,
        },
        semester: {
          idSemester: enrollment.semester.idSemester,
        },
        isActive: true,
        role: CourseRelations.ASSISTANT,
      },
    });

    if (!assistantEnrollment) {
      throw new ForbiddenException('No tienes permisos para gestionar esta matrícula');
    }

    return enrollment;
  }
}
