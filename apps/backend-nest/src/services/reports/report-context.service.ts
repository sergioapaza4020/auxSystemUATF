import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { CourseRelations } from '@common/enums/courseRelations';
import { assistantGradeItemLabel } from '@repo/grade-calculations/assistant-grade-items';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { attendanceDateValue } from '@common/utils/attendance-session-policy';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { Activity } from 'src/entities/activities/activity.entity';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { Grade } from 'src/entities/grades/grades.entity';
import { Course } from 'src/entities/courses/courses.entity';
import { EnrollmentsService } from 'src/services/enrollments/enrollments.service';
import { AttendancesService } from 'src/services/attendances/attendances.service';

export const REPORT_PERMISSION = 'enrollment.get-students-by-enrollment';
export const REPORT_ATTENDANCE_PERMISSION = 'attendance.session.get-by-enrollment';

export function reportCan(user: JwtPayload, permission: string) {
  return user.roles.includes('SUPERADMIN') || user.permissions.includes(permission);
}

export function reportIdentity(enrollment: Enrollment) {
  return {
    enrollmentId: enrollment.idEnrollment,
    assistantId: enrollment.user.idUser,
    courseId: enrollment.course.idCourse,
    semesterId: enrollment.semester.idSemester,
    group: enrollment.course.group,
  };
}

export function describeReportContext(enrollment: Enrollment) {
  const identity = reportIdentity(enrollment);
  return {
    ...identity,
    contextKey: Object.values(identity).join(':'),
    subject: enrollment.course.name,
    code: enrollment.course.code,
    period: enrollment.semester.period,
    year: enrollment.semester.year,
  };
}

function fullName(user: Enrollment['user']) {
  return [user.name, user.lastname].filter(Boolean).join(' ');
}

@Injectable()
export class ReportContextService {
  constructor(
    @InjectRepository(Enrollment) private readonly repository: Repository<Enrollment>,
    private readonly enrollments: EnrollmentsService,
    private readonly attendance: AttendancesService,
  ) {}

  async list(user: JwtPayload) {
    const rows = await this.repository.find({
      where: {
        user: { idUser: user.idUser, isActive: true },
        role: CourseRelations.ASSISTANT,
        isActive: true,
      },
      relations: { user: true, course: true, semester: true },
      order: {
        semester: { year: 'DESC', period: 'DESC' },
        course: { name: 'ASC', group: 'ASC' },
        idEnrollment: 'ASC',
      },
    });
    return rows.map(describeReportContext);
  }

  async own(user: JwtPayload, id: number, manager?: EntityManager) {
    if (manager) {
      // Enrollment updates already acquire a write lock on this row.
      const locked = await manager.getRepository(Enrollment).findOne({
        where: { idEnrollment: id, isActive: true, role: CourseRelations.ASSISTANT },
        select: { idEnrollment: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Asignación de auxiliar no disponible');
    }
    const enrollment = await this.enrollments.getAssistantEnrollment(user.idUser, id, manager);
    if (!enrollment.user.isActive)
      throw new NotFoundException('Asignación de auxiliar no disponible');
    if (manager) {
      // Group is part of the draft identity and can change without updating the enrollment row.
      const course = await manager.getRepository(Course).findOneOrFail({
        where: { idCourse: enrollment.course.idCourse },
        select: { idCourse: true, group: true },
        lock: { mode: 'pessimistic_read' },
      });
      enrollment.course.group = course.group;
    }
    return enrollment;
  }

  async read(user: JwtPayload, enrollment: Enrollment, includeDocumentDetails = false) {
    const id = enrollment.idEnrollment;
    const { courseId, semesterId } = reportIdentity(enrollment);
    const [course, teachers, students, sessionSummaries] = await Promise.all([
      this.repository.manager.getRepository(Course).findOneOrFail({
        where: { idCourse: courseId },
        relations: { career: { faculty: true, director: true } },
      }),
      this.repository.find({
        where: {
          course: { idCourse: courseId },
          semester: { idSemester: semesterId },
          role: CourseRelations.TEACHER,
          isActive: true,
          user: { isActive: true },
        },
        relations: { user: true },
        order: { idEnrollment: 'ASC' },
      }),
      this.enrollments.getStudentsByEnrollment(user.idUser, id),
      reportCan(user, REPORT_ATTENDANCE_PERMISSION)
        ? this.attendance.getSessionsByEnrollment(user.idUser, id)
        : null,
    ]);
    const { grades, activities, practiceScores } = reportCan(user, 'grade.get-by-enrollment')
      ? await this.repository.manager.transaction('REPEATABLE READ', (manager) =>
          this.readGrades(manager, user.idUser, id, students, includeDocumentDetails),
        )
      : { grades: null, activities: [], practiceScores: [] };
    const attendanceRecords = sessionSummaries?.length
      ? await this.repository.manager
          .getRepository(Attendance)
          .createQueryBuilder('mark')
          .select('mark.id_attendance_session', 'id')
          .addSelect('COUNT(*)', 'count')
          .where('mark.id_attendance_session IN (:...sessions)', {
            sessions: sessionSummaries.map(({ idAttendanceSession }) => idAttendanceSession),
          })
          .groupBy('mark.id_attendance_session')
          .getRawMany<{ id: number; count: string }>()
      : [];
    const recordCounts = new Map(attendanceRecords.map(({ id, count }) => [id, Number(count)]));
    const sessions =
      sessionSummaries
        ?.map((session) => ({
          id: session.idAttendanceSession,
          date: attendanceDateValue(session.date),
          topic: session.topic,
          activity: session.activity,
          mode: session.mode,
          state: session.state,
          isComputable: session.isComputable,
          recordCount: recordCounts.get(session.idAttendanceSession) ?? 0,
          present: session.presentCount,
          excused: session.excusedCount,
          absent: session.absentCount,
          pending: session.pendingCount,
          totalStudents: session.totalStudents,
          percentage: session.isComputable ? session.percentage : null,
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id) ?? null;
    const eligibleSessions = (sessions ?? []).filter(({ isComputable }) => isComputable);
    const attendanceDetailRows =
      includeDocumentDetails && eligibleSessions.length && students.length
        ? await this.repository.manager.getRepository(Attendance).find({
            where: {
              attendanceSession: {
                idAttendanceSession: In(eligibleSessions.map(({ id }) => id)),
              },
              enrollment: { idEnrollment: In(students.map(({ idEnrollment }) => idEnrollment)) },
            },
            relations: { attendanceSession: true, enrollment: true },
          })
        : [];
    const attendanceByPair = new Map(
      attendanceDetailRows.map((row) => [
        `${row.attendanceSession.idAttendanceSession}:${row.enrollment.idEnrollment}`,
        row.status,
      ]),
    );
    const attendanceDetails =
      includeDocumentDetails && reportCan(user, REPORT_ATTENDANCE_PERMISSION) && sessions !== null
        ? eligibleSessions.flatMap((session) =>
            students.map((student) => ({
              sessionId: session.id,
              date: session.date,
              enrollmentId: student.idEnrollment,
              student: fullName(student.user),
              status: attendanceByPair.get(`${session.id}:${student.idEnrollment}`) ?? null,
            })),
          )
        : null;
    const careers = course.career.filter((career) => career.isActive);
    const destination = careers.length === 1 ? careers[0] : null;
    const director = destination?.director;
    const presentationRecipient =
      destination && director?.isActive && fullName(director).trim()
        ? { name: fullName(director), title: `Dirección de ${destination.name}` }
        : null;
    return {
      context: describeReportContext(enrollment),
      assistant: {
        name: fullName(enrollment.user),
        ci: enrollment.user.ci,
        ru: enrollment.user.ru ?? null,
      },
      careers: careers.map((career) => ({
        id: career.idCareer,
        name: career.name,
        faculty: career.faculty.name,
      })),
      presentationRecipient,
      teachers: teachers.map(({ user }) => fullName(user)),
      students: students.map(({ idEnrollment, user }) => ({
        idEnrollment,
        name: fullName(user),
        ci: user.ci ?? null,
        ru: user.ru ?? null,
      })),
      grades,
      activities,
      practiceScores,
      attendanceDetails,
      sessions,
      attendanceAverage: null,
    };
  }

  private async readGrades(
    manager: EntityManager,
    userId: number,
    enrollmentId: number,
    students: Enrollment[],
    includeDocumentDetails: boolean,
  ) {
    // Coverage and computed results must use the same snapshot while grades are being entered.
    const grades = await this.enrollments.getStudentGradeSummary(
      userId,
      enrollmentId,
      students,
      manager,
    );
    const criterionIds =
      grades.scheme?.details.map(({ idGradeSchemeDetail }) => idGradeSchemeDetail) ?? [];
    const activities = grades?.scheme
      ? await manager.getRepository(Activity).find({
          where: {
            isActive: true,
            deletedAt: IsNull(),
            includeInReport: true,
            gradeSchemeDetail: {
              idGradeSchemeDetail: In(criterionIds),
            },
          },
          relations: { gradeSchemeDetail: true },
          order: { dueDate: 'ASC', idActivity: 'ASC' },
        })
      : [];
    const practiceCriterionIds =
      grades.scheme?.details
        .filter(({ name }) => assistantGradeItemLabel(name) === 'Prácticas')
        .map(({ idGradeSchemeDetail }) => idGradeSchemeDetail) ?? [];
    const practiceActivities = activities.filter(({ gradeSchemeDetail }) =>
      practiceCriterionIds.includes(gradeSchemeDetail.idGradeSchemeDetail),
    );
    const practiceScores =
      includeDocumentDetails && students.length && practiceActivities.length
        ? await manager.getRepository(Grade).find({
            where: {
              enrollment: { idEnrollment: In(students.map(({ idEnrollment }) => idEnrollment)) },
              activity: { idActivity: In(practiceActivities.map(({ idActivity }) => idActivity)) },
            },
            relations: { enrollment: true, activity: true },
            order: { idGrade: 'ASC' },
          })
        : [];
    return {
      // Preserve the shared academic calculation exactly. Rechecking individual Grade rows here
      // made the DSA mark results pending even when the grade module had computed them.
      grades,
      activities: activities.map(({ idActivity, name, dueDate, gradeSchemeDetail }) => ({
        idActivity,
        name,
        dueDate,
        criterionId: gradeSchemeDetail.idGradeSchemeDetail,
      })),
      practiceScores: practiceScores.map(({ enrollment, activity, score }) => ({
        enrollmentId: enrollment.idEnrollment,
        activityId: activity!.idActivity,
        score: Number(score),
      })),
    };
  }
}
