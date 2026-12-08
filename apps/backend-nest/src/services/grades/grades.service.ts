import { randomUUID } from 'node:crypto';
import { activeCriteria } from '@repo/grade-calculations';
import { StudentRosterQueryDto } from 'src/dtos/enrollments/student-roster-query.dto';
import { getStudentRosterPage } from '@common/utils/student-roster';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, QueryFailedError, Repository } from 'typeorm';
import { ACTIVITY_ORDER } from '@common/utils/activity-rules';
import {
  assertGradeActivity,
  assertGradeSchemeAccess,
  assertGradeScore,
} from '@common/utils/grade-rules';
import { isAttendanceCriterion } from '@repo/grade-calculations';
import { CourseRelations } from '@common/enums/courseRelations';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { GradeScheme } from 'src/entities/grade-schemes/grade-schemes.entity';
import type { GradeMatrixDto } from 'src/dtos/grades/grade-matrix.dto';
import type { BulkActivityGradesDto } from 'src/dtos/grades/bulk-activity-grades.dto';

import { CreateGradeDto } from 'src/dtos/grades/create-grade.dto';
import { UpdateGradeDto } from 'src/dtos/grades/update-grade.dto';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { GradeSchemeDetail } from 'src/entities/grade-scheme-detail/grade-scheme-detail.entity';
import { Grade } from 'src/entities/grades/grades.entity';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { Activity } from 'src/entities/activities/activity.entity';
import { AuditService } from '../audit/audit.service';
import type { AuditEvent } from '../audit/audit-event';
import { gradeAuditKey, lockGradeCells, retryGradeWrite } from './grade-write-coordination';

type PersistedGradeCell = {
  id_grade: number;
  id_enrollment: number;
  id_activity: number;
  id_grade_scheme_detail: number;
  score: string;
};

@Injectable()
export class GradesService {
  constructor(
    @InjectRepository(Grade)
    private readonly gradeRepository: Repository<Grade>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepository: Repository<Enrollment>,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly audit: AuditService,
  ) {}

  async create(idUser: number, dto: CreateGradeDto) {
    assertGradeScore(dto.score);
    return this.gradeRepository.manager.transaction(async (manager) => {
      const enrollment = await manager.getRepository(Enrollment).findOne({
        where: {
          idEnrollment: dto.enrollmentId,
        },
        relations: {
          course: {
            gradeScheme: true,
          },
          semester: true,
        },
      });

      if (!enrollment) {
        throw new NotFoundException('Matriculación no encontrada');
      }

      await this.enrollmentsService.getManagedEnrollment(idUser, dto.enrollmentId, true, manager);

      const detail = await manager.getRepository(GradeSchemeDetail).findOne({
        lock: { mode: 'pessimistic_read', tables: ['grade_scheme_details'] },
        where: {
          idGradeSchemeDetail: dto.gradeSchemeDetailId,
        },
        relations: {
          gradeScheme: {
            assistantEnrollment: {
              user: true,
              course: true,
              semester: true,
            },
          },
          gradeItem: true,
        },
      });

      if (!detail) {
        throw new NotFoundException('Detalle del esquema de notas no encontrado');
      }

      assertGradeSchemeAccess(idUser, enrollment, detail);

      let activity: Activity | null = null;

      if (dto.activityId !== undefined) {
        activity = await manager.getRepository(Activity).findOne({
          lock: { mode: 'pessimistic_read', tables: ['activities'] },
          where: {
            idActivity: dto.activityId,
            isActive: true,
          },
          relations: {
            gradeSchemeDetail: {
              gradeScheme: true,
            },
          },
        });

        assertGradeActivity(activity, detail);
      }

      // The activity path has a partial unique index. Component grades need coordination
      // even when there is no Grade row to lock yet.
      if (activity) {
        await lockGradeCells(manager, [
          { enrollmentId: enrollment.idEnrollment, activityId: activity.idActivity },
        ]);
      } else {
        await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `grade-component:${enrollment.idEnrollment}:${detail.idGradeSchemeDetail}`,
        ]);
      }
      const repository = manager.getRepository(Grade);
      let existing: Grade | null = null;

      if (activity) {
        existing = await repository.findOne({
          where: {
            enrollment: {
              idEnrollment: enrollment.idEnrollment,
            },
            activity: {
              idActivity: activity.idActivity,
            },
          },
        });
      } else {
        existing = await repository
          .createQueryBuilder('grade')
          .leftJoin('grade.enrollment', 'enrollment')
          .leftJoin('grade.gradeSchemeDetail', 'gradeSchemeDetail')
          .where('enrollment.id_enrollment = :idEnrollment', {
            idEnrollment: enrollment.idEnrollment,
          })
          .andWhere('gradeSchemeDetail.id_grade_scheme_detail = :idGradeSchemeDetail', {
            idGradeSchemeDetail: detail.idGradeSchemeDetail,
          })
          .andWhere('grade.id_activity IS NULL')
          .getOne();
      }

      if (existing) {
        throw new ConflictException(
          activity
            ? 'Ya existe una nota para esta actividad'
            : 'Ya existe una nota para este componente',
        );
      }

      const grade = repository.create({
        enrollment,
        gradeSchemeDetail: detail,
        activity,
        score: dto.score,
      });

      let saved: Grade;
      try {
        saved = await repository.save(grade);
      } catch (error) {
        const databaseError =
          error instanceof QueryFailedError
            ? (error.driverError as { code?: string; constraint?: string })
            : null;
        if (
          databaseError?.code === '23505' &&
          databaseError.constraint === 'UQ_grade_enrollment_activity'
        ) {
          throw new ConflictException('Ya existe una nota para esta actividad');
        }
        throw error;
      }

      const snapshot = await this.gradeAuditSnapshot(manager, saved.idGrade);
      await this.recordGrade(
        manager,
        idUser,
        saved.idGrade,
        'CREATE',
        snapshot,
        null,
        snapshot.state,
      );
      return saved;
    });
  }

  async getByEnrollment(idUser: number, idEnrollment: number) {
    const enrollment = await this.enrollmentRepository.findOne({
      where: {
        idEnrollment,
      },
      relations: {
        user: true,
        course: true,
        semester: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Matriculación no encontrada');
    }

    if (enrollment.user.idUser !== idUser) {
      await this.enrollmentsService.getManagedEnrollment(idUser, idEnrollment, false);
    }

    return this.gradeRepository.find({
      where: [
        { enrollment: { idEnrollment }, activity: IsNull() },
        { enrollment: { idEnrollment }, activity: { isActive: true, deletedAt: IsNull() } },
      ],
      relations: {
        gradeSchemeDetail: {
          gradeItem: true,
          gradeScheme: true,
        },
        activity: true,
      },
      order: {
        gradeSchemeDetail: {
          order: 'ASC',
        },
        activity: ACTIVITY_ORDER,
      },
    });
  }

  async getOne(idUser: number, idGrade: number, manager?: EntityManager) {
    const repository = manager?.getRepository(Grade) ?? this.gradeRepository;
    const grade = await repository.findOne({
      ...(manager && { lock: { mode: 'pessimistic_write', tables: ['grades'] } }),
      where: {
        idGrade,
      },
      relations: {
        enrollment: {
          user: true,
          course: true,
          semester: true,
        },
        gradeSchemeDetail: {
          gradeItem: true,
          gradeScheme: true,
        },
        activity: true,
      },
    });

    if (!grade) {
      throw new NotFoundException('No encontramos la calificación solicitada.');
    }

    if (grade.enrollment.user.idUser !== idUser) {
      await this.enrollmentsService.getManagedEnrollment(
        idUser,
        grade.enrollment.idEnrollment,
        true,
        manager,
      );
    }

    return grade;
  }

  async update(idUser: number, idGrade: number, dto: UpdateGradeDto) {
    return this.gradeRepository.manager.transaction(async (manager) => {
      // Match bulk lock order before taking the Grade row used for the audit snapshot.
      await manager.query(
        `SELECT detail.id_grade_scheme_detail
         FROM grade_scheme_details detail
         JOIN grades grade ON grade.id_grade_scheme_detail = detail.id_grade_scheme_detail
         WHERE grade.id_grade = $1 FOR SHARE OF detail`,
        [idGrade],
      );
      const grade = await this.getOne(idUser, idGrade, manager);

      if (grade.gradeSchemeDetail.isActive === false)
        throw new BadRequestException('El criterio está archivado y sus notas son históricas');

      const before = {
        score: grade.score,
        enrollmentId: grade.enrollment.idEnrollment,
        activityId: grade.activity?.idActivity ?? null,
        criterionId: grade.gradeSchemeDetail.idGradeSchemeDetail,
      };
      if (dto.score !== undefined) {
        assertGradeScore(dto.score);
        grade.score = dto.score;
      }

      const saved = await manager.getRepository(Grade).save(grade);
      const snapshot = await this.gradeAuditSnapshot(manager, idGrade);
      await this.recordGrade(manager, idUser, idGrade, 'UPDATE', snapshot, before, snapshot.state);
      return saved;
    });
  }

  async remove(idUser: number, idGrade: number) {
    return this.gradeRepository.manager.transaction(async (manager) => {
      const grade = await this.getOne(idUser, idGrade, manager);
      const snapshot = await this.gradeAuditSnapshot(manager, idGrade);
      await manager.getRepository(Grade).remove(grade);
      await this.recordGrade(manager, idUser, idGrade, 'DELETE', snapshot, snapshot.state, null);
      return { message: 'La calificación se eliminó correctamente.' };
    });
  }

  private async gradeAuditSnapshot(manager: EntityManager, idGrade: number) {
    // Read the persisted numeric value, including PostgreSQL scale, without changing the HTTP response.
    const snapshot = await manager
      .getRepository(Grade)
      .createQueryBuilder('grade')
      .innerJoin('grade.enrollment', 'enrollment')
      .leftJoin('enrollment.course', 'course')
      .leftJoin('grade.gradeSchemeDetail', 'detail')
      .leftJoin('detail.gradeScheme', 'scheme')
      .select('grade.score', 'score')
      .addSelect('grade.id_enrollment', 'enrollmentId')
      .addSelect('grade.id_activity', 'activityId')
      .addSelect('grade.id_grade_scheme_detail', 'criterionId')
      .addSelect('course.idCourse', 'courseId')
      .addSelect('course.group', 'group')
      .addSelect('enrollment.id_semester', 'semesterId')
      .addSelect('scheme.id_assistant_enrollment', 'assistantEnrollmentId')
      .where('grade.idGrade = :idGrade', { idGrade })
      .getRawOne<{
        score: string;
        enrollmentId: number;
        activityId: number | null;
        criterionId: number | null;
        courseId: number | null;
        group: number | null;
        semesterId: number | null;
        assistantEnrollmentId: number | null;
      }>();
    if (!snapshot) throw new NotFoundException('No encontramos la calificación solicitada.');
    const { courseId, group, semesterId, assistantEnrollmentId, ...state } = snapshot;
    return {
      state,
      context: {
        ...(courseId !== null && { courseId }),
        ...(group !== null && { group }),
        ...(semesterId !== null && { semesterId }),
        enrollmentId: state.enrollmentId,
      },
      assistantEnrollmentId,
    };
  }

  private async recordGrade(
    manager: EntityManager,
    idUser: number,
    idGrade: number,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    { context, assistantEnrollmentId }: Awaited<ReturnType<GradesService['gradeAuditSnapshot']>>,
    before: Extract<AuditEvent, { entityType: 'GRADE' }>['before'],
    after: Extract<AuditEvent, { entityType: 'GRADE' }>['after'],
  ) {
    const operation = randomUUID();
    await this.audit.record(manager, {
      entityType: 'GRADE',
      entityId: idGrade,
      action,
      actor: { type: 'USER', id: idUser },
      outcome: 'CONFIRMED',
      origin: 'HTTP',
      context,
      metadata: assistantEnrollmentId === null ? undefined : { assistantEnrollmentId },
      correlationId: operation,
      idempotencyKey: operation,
      before,
      after,
    });
  }

  async getMatrix(
    idUser: number,
    idAssistantEnrollment: number,
    detailId?: number,
    query?: StudentRosterQueryDto,
  ): Promise<GradeMatrixDto> {
    const assistant = await this.enrollmentsService.getAssistantEnrollment(
      idUser,
      idAssistantEnrollment,
    );
    const manager = this.gradeRepository.manager;
    const scheme = await manager.getRepository(GradeScheme).findOne({
      where: { assistantEnrollment: { idEnrollment: idAssistantEnrollment }, isActive: true },
      relations: { details: { gradeItem: true } },
    });
    const matrix: GradeMatrixDto = {
      enrollment: {
        idEnrollment: assistant.idEnrollment,
        idCourse: assistant.course.idCourse,
        code: assistant.course.code,
        name: assistant.course.name,
        group: assistant.course.group,
        assistantName: `${assistant.user.name} ${assistant.user.lastname}`,
      },
      scheme: scheme
        ? {
            idGradeScheme: scheme.idGradeScheme,
            assistantPercentage: Number(scheme.assistantPercentage ?? 100),
          }
        : null,
      criteria: [],
      detail: null,
      activities: [],
      students: [],
      grades: [],
    };
    const roster = query
      ? await getStudentRosterPage(manager.getRepository(Enrollment), assistant, query)
      : undefined;
    if (roster) matrix.meta = roster.meta;
    if (!scheme) return matrix;
    const details = activeCriteria(scheme.details)
      .filter((detail) => !isAttendanceCriterion(detail.gradeItem.name))
      .sort((a, b) => a.order - b.order || a.idGradeSchemeDetail - b.idGradeSchemeDetail);
    const counts = await manager
      .getRepository(Activity)
      .createQueryBuilder('activity')
      .select('activity.id_grade_scheme_detail', 'detailId')
      .addSelect('COUNT(*)', 'count')
      .innerJoin('activity.gradeSchemeDetail', 'detail')
      .where('detail.id_grade_scheme = :schemeId', { schemeId: scheme.idGradeScheme })
      .andWhere('activity.isActive = true')
      .groupBy('activity.id_grade_scheme_detail')
      .getRawMany<{ detailId: number; count: string }>();
    const activityCounts = new Map(counts.map((row) => [Number(row.detailId), Number(row.count)]));
    matrix.criteria = details.map((detail) => ({
      idGradeSchemeDetail: detail.idGradeSchemeDetail,
      name: detail.gradeItem.name,
      percentage: Number(detail.percentage),
      activityCount: activityCounts.get(detail.idGradeSchemeDetail) ?? 0,
    }));
    const detail =
      detailId === undefined
        ? (details.find((item) => activityCounts.has(item.idGradeSchemeDetail)) ?? details[0])
        : details.find((item) => item.idGradeSchemeDetail === detailId);
    if (detailId !== undefined && !detail)
      throw new BadRequestException(
        'El criterio no pertenece al esquema de actividades del auxiliar',
      );
    if (!detail) return matrix;
    matrix.detail = {
      ...(scheme.practicesEnabled === false &&
        detail.gradeItem.scopeCourseId == null &&
        detail.gradeItem.name === 'Prácticas' && { registrationDisabled: true }),
      idGradeSchemeDetail: detail.idGradeSchemeDetail,
      name: detail.gradeItem.name,
      percentage: Number(detail.percentage),
    };
    const [activities, students] = await Promise.all([
      manager.getRepository(Activity).find({
        where: {
          gradeSchemeDetail: { idGradeSchemeDetail: detail.idGradeSchemeDetail },
          isActive: true,
          deletedAt: IsNull(),
        },
        select: {
          idActivity: true,
          name: true,
          dueDate: true,
          description: true,
          publicationDate: true,
          countsTowardGrade: true,
          includeInReport: true,
        },
        order: ACTIVITY_ORDER,
      }),
      roster
        ? Promise.resolve(roster.data)
        : manager.getRepository(Enrollment).find({
            where: {
              course: { idCourse: assistant.course.idCourse },
              semester: { idSemester: assistant.semester.idSemester },
              role: CourseRelations.STUDENT,
              isActive: true,
            },
            select: {
              idEnrollment: true,
              user: { idUser: true, name: true, lastname: true, ci: true, ru: true },
            },
            relations: { user: true },
            order: { user: { lastname: 'ASC', name: 'ASC' }, idEnrollment: 'ASC' },
          }),
    ]);
    matrix.activities = activities.map((activity) => ({
      idActivity: activity.idActivity,
      name: activity.name,
      dueDate: activity.dueDate,
      description: activity.description ?? null,
      publicationDate: activity.publicationDate,
      countsTowardGrade: activity.countsTowardGrade,
      includeInReport: activity.includeInReport,
    }));
    matrix.students = students.map((student) => ({
      idEnrollment: student.idEnrollment,
      name: student.user.name,
      lastname: student.user.lastname,
      ci: student.user.ci == null ? null : String(student.user.ci),
      ru: student.user.ru == null ? null : String(student.user.ru),
    }));
    if (!activities.length || !students.length) return matrix;
    const grades = await manager
      .getRepository(Grade)
      .createQueryBuilder('grade')
      .select('grade.idGrade', 'idGrade')
      .addSelect('grade.id_enrollment', 'enrollmentId')
      .addSelect('grade.id_activity', 'activityId')
      .addSelect('grade.score', 'score')
      .where('grade.id_grade_scheme_detail = :detailId', { detailId: detail.idGradeSchemeDetail })
      .andWhere('grade.id_enrollment IN (:...studentIds)', {
        studentIds: students.map((student) => student.idEnrollment),
      })
      .andWhere('grade.id_activity IN (:...activityIds)', {
        activityIds: activities.map((activity) => activity.idActivity),
      })
      .getRawMany<{ idGrade: number; enrollmentId: number; activityId: number; score: string }>();
    matrix.grades = grades.map((grade) => ({
      ...grade,
      idGrade: Number(grade.idGrade),
      enrollmentId: Number(grade.enrollmentId),
      activityId: Number(grade.activityId),
      score: Number(grade.score),
    }));
    return matrix;
  }

  async saveBulk(
    user: Pick<JwtPayload, 'idUser' | 'roles' | 'permissions'>,
    idAssistantEnrollment: number,
    dto: BulkActivityGradesDto,
    imported?: { manager: EntityManager; updateExisting: boolean; operationId: string },
  ) {
    // The existing decorator is OR-based; mixed upserts must require BOTH write permissions.
    if (
      !user.roles.includes('SUPERADMIN') &&
      (!user.permissions.includes('grade.create') ||
        ((!imported || imported.updateExisting) && !user.permissions.includes('grade.update')))
    ) {
      throw new ForbiddenException(
        imported && !imported.updateExisting
          ? 'Se requiere permiso para crear calificaciones'
          : 'Se requieren los permisos para crear y actualizar calificaciones',
      );
    }
    if (!dto.grades.length || dto.grades.length > 1000)
      throw new BadRequestException('Envía entre 1 y 1000 calificaciones por operación');
    const keys = new Set<string>();
    for (const grade of dto.grades) {
      assertGradeScore(grade.score);
      const key = `${grade.enrollmentId}:${grade.activityId}`;
      if (keys.has(key))
        throw new BadRequestException('No se puede repetir una celda en la operación');
      keys.add(key);
    }
    const correlationId = imported?.operationId ?? randomUUID();
    const write = async (manager: EntityManager) => {
      const assistant = await this.enrollmentsService.getAssistantEnrollment(
        user.idUser,
        idAssistantEnrollment,
        manager,
      );
      const activityIds = [...new Set(dto.grades.map((grade) => grade.activityId))];
      const enrollmentIds = [...new Set(dto.grades.map((grade) => grade.enrollmentId))];
      // Keep rule rows stable while validating and writing the requested cells.
      await manager.query(
        `SELECT detail.id_grade_scheme_detail
         FROM grade_scheme_details detail
         WHERE EXISTS (
           SELECT 1 FROM activities activity
           WHERE activity.id_grade_scheme_detail = detail.id_grade_scheme_detail
             AND activity.id_activity = ANY($1::int[])
         )
         ORDER BY detail.id_grade_scheme_detail FOR SHARE OF detail`,
        [activityIds],
      );
      await manager.query(
        `SELECT id_activity FROM activities WHERE id_activity = ANY($1::int[])
         ORDER BY id_activity FOR SHARE`,
        [activityIds],
      );
      const scheme = await manager.getRepository(GradeScheme).findOne({
        where: { assistantEnrollment: { idEnrollment: idAssistantEnrollment }, isActive: true },
        relations: { details: { gradeItem: true } },
      });
      if (!scheme) throw new NotFoundException('No existe un esquema activo del auxiliar');
      scheme.assistantEnrollment = assistant;
      const [activities, students] = await Promise.all([
        manager.getRepository(Activity).find({
          where: { idActivity: In(activityIds), isActive: true, deletedAt: IsNull() },
          relations: { gradeSchemeDetail: { gradeScheme: true } },
        }),
        manager.getRepository(Enrollment).find({
          where: {
            idEnrollment: In(enrollmentIds),
            course: { idCourse: assistant.course.idCourse },
            semester: { idSemester: assistant.semester.idSemester },
            role: CourseRelations.STUDENT,
            isActive: true,
          },
          relations: { course: true, semester: true },
        }),
      ]);
      const activityMap = new Map(activities.map((activity) => [activity.idActivity, activity]));
      const studentMap = new Map(students.map((student) => [student.idEnrollment, student]));
      const detailMap = new Map(
        activeCriteria(scheme.details).map((detail) => [detail.idGradeSchemeDetail, detail]),
      );
      const values = dto.grades.map((input) => {
        const student = studentMap.get(input.enrollmentId);
        if (!student)
          throw new ForbiddenException(
            'Hay una matrícula que no pertenece a la materia y semestre del auxiliar',
          );
        const activity = activityMap.get(input.activityId);
        const detail = activity
          ? detailMap.get(activity.gradeSchemeDetail.idGradeSchemeDetail)
          : undefined;
        if (!detail || isAttendanceCriterion(detail.gradeItem.name))
          throw new ForbiddenException(
            'Hay una actividad que no pertenece a un criterio editable del auxiliar',
          );
        detail.gradeScheme = scheme;
        assertGradeSchemeAccess(user.idUser, student, detail);
        const validActivity = activity ?? null;
        assertGradeActivity(validActivity, detail);
        return {
          enrollment: { idEnrollment: student.idEnrollment },
          activity: { idActivity: validActivity.idActivity },
          gradeSchemeDetail: { idGradeSchemeDetail: detail.idGradeSchemeDetail },
          score: input.score,
        };
      });
      await lockGradeCells(manager, dto.grades);
      const enrollmentKeys = dto.grades.map(({ enrollmentId }) => enrollmentId);
      const activityKeys = dto.grades.map(({ activityId }) => activityId);
      const previous = await manager.query<(PersistedGradeCell & { unchanged: boolean })[]>(
        `SELECT grade.id_grade, grade.id_enrollment, grade.id_activity,
                grade.id_grade_scheme_detail, grade.score,
                grade.score = cell.score::numeric(5,2) AS unchanged
         FROM grades AS grade
         JOIN unnest($1::int[], $2::int[], $3::numeric[]) AS cell(enrollment_id, activity_id, score)
           ON grade.id_enrollment = cell.enrollment_id AND grade.id_activity = cell.activity_id
         ORDER BY grade.id_enrollment, grade.id_activity
         FOR UPDATE OF grade`,
        [enrollmentKeys, activityKeys, dto.grades.map(({ score }) => score)],
      );
      const cellKey = (row: PersistedGradeCell) => `${row.id_enrollment}:${row.id_activity}`;
      const beforeByCell = new Map(previous.map((row) => [cellKey(row), row]));
      const onlyCreate = imported && !imported.updateExisting;
      const unchanged = onlyCreate ? [] : previous.filter((row) => row.unchanged);
      const unchangedKeys = new Set(unchanged.map(cellKey));
      const writes = values.filter(
        (value) =>
          !unchangedKeys.has(`${value.enrollment.idEnrollment}:${value.activity.idActivity}`),
      );
      const result = writes.length
        ? await manager
            .getRepository(Grade)
            .createQueryBuilder()
            .insert()
            .into(Grade)
            .values(writes)
            .onConflict(
              onlyCreate
                ? '("id_enrollment", "id_activity") WHERE "id_activity" IS NOT NULL DO NOTHING'
                : '("id_enrollment", "id_activity") WHERE "id_activity" IS NOT NULL DO UPDATE SET "score" = EXCLUDED."score" WHERE "grades"."id_grade" = ANY(CAST(:lockedGradeIds AS int[]))',
            )
            .setParameter(
              'lockedGradeIds',
              previous.map((row) => row.id_grade),
            )
            // Database names in an array are treated as entity property paths and omit relation FKs.
            .returning(
              '"id_grade", "id_enrollment", "id_activity", "id_grade_scheme_detail", "score"',
            )
            .execute()
        : undefined;
      const rows = (result?.raw ?? []) as PersistedGradeCell[];
      if (!onlyCreate && rows.length !== writes.length)
        throw new ConflictException('Las notas cambiaron. Vuelve a cargar las calificaciones');
      const projection = (row: PersistedGradeCell) => ({
        enrollmentId: row.id_enrollment,
        activityId: row.id_activity,
        criterionId: row.id_grade_scheme_detail,
        score: row.score,
      });
      await this.audit.recordMany(
        manager,
        rows.map((row): AuditEvent => {
          const prior = beforeByCell.get(cellKey(row));
          const after = projection(row);
          return {
            entityType: 'GRADE',
            entityId: row.id_grade,
            action: prior ? 'UPDATE' : 'CREATE',
            outcome: 'CONFIRMED',
            origin: 'HTTP',
            actor: { type: 'USER', id: user.idUser },
            context: {
              enrollmentId: after.enrollmentId,
              courseId: assistant.course.idCourse,
              semesterId: assistant.semester.idSemester,
              group: assistant.course.group,
            },
            metadata: { assistantEnrollmentId: idAssistantEnrollment },
            correlationId,
            operationId: imported?.operationId,
            idempotencyKey: gradeAuditKey(correlationId, after),
            before: prior ? projection(prior) : null,
            after,
          };
        }),
      );
      const confirmed = new Map([...rows, ...unchanged].map((row) => [cellKey(row), row]));
      return {
        grades: dto.grades.flatMap(({ enrollmentId, activityId }) => {
          const row = confirmed.get(`${enrollmentId}:${activityId}`);
          return row
            ? [
                {
                  idGrade: Number(row.id_grade),
                  enrollmentId: Number(row.id_enrollment),
                  activityId: Number(row.id_activity),
                  score: Number(row.score),
                },
              ]
            : [];
        }),
      };
    };
    return imported
      ? write(imported.manager)
      : retryGradeWrite(() => this.gradeRepository.manager.transaction(write));
  }
}
