import { isRetiredGlobalGradeItem } from '@repo/grade-calculations/assistant-grade-items';
import { CourseRelations } from '@common/enums/courseRelations';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ActivityCreateDto } from 'src/dtos/activities/activity-create.dto';
import { ActivityUpdateDto } from 'src/dtos/activities/activity-update.dto';
import { Grade } from 'src/entities/grades/grades.entity';
import { Activity } from 'src/entities/activities/activity.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { GradeSchemeDetail } from 'src/entities/grade-scheme-detail/grade-scheme-detail.entity';
import { EntityManager, IsNull, Not, Repository, type FindOptionsWhere } from 'typeorm';
import { Course } from 'src/entities/courses/courses.entity';
import { ACTIVITY_ORDER } from '@common/utils/activity-rules';
import { AuditService } from '../audit/audit.service';
import {
  activityState,
  evaluationContext,
  recordEvaluation,
} from '../grade-schemes/evaluation-audit';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activityRepository: Repository<Activity>,
    private readonly audit: AuditService,
  ) {}

  private lockCourse(manager: EntityManager, idCourse: number) {
    return manager.getRepository(Course).findOneOrFail({
      where: { idCourse },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private async validateActivityWeight(
    manager: EntityManager,
    detail: GradeSchemeDetail,
    next: { idActivity?: number; countsTowardGrade?: boolean; isActive?: boolean },
  ) {
    if (
      Number(detail.percentage) <= 0 ||
      (next.isActive !== false && next.countsTowardGrade !== false)
    )
      return;

    const siblings = {
      gradeSchemeDetail: { idGradeSchemeDetail: detail.idGradeSchemeDetail },
      isActive: true,
      ...(next.idActivity && { idActivity: Not(next.idActivity) }),
    };
    const activities = manager.getRepository(Activity);
    if (
      next.isActive === false &&
      !(await activities.existsBy({ ...siblings, countsTowardGrade: false }))
    )
      return;
    if (await activities.existsBy({ ...siblings, countsTowardGrade: true })) return;

    throw new ConflictException(
      'Un criterio con solo actividades informativas debe tener ponderación 0%. Ajusta el esquema o añade una actividad que participe en el promedio.',
    );
  }

  private async saveActivity(
    manager: EntityManager,
    activity: Activity,
    enrollment: Enrollment,
    actorId: number,
    before: ReturnType<typeof activityState> | null,
    operationId?: string,
  ) {
    const idCourse = enrollment.course.idCourse;
    if (activity.isActive !== false) {
      activity.name = activity.name.trim();
      if (!activity.name)
        throw new BadRequestException('El nombre de la actividad no puede estar vacío');
      const names = await this.listActiveNames(idCourse, manager, activity.idActivity);
      if (names.some(({ name }) => name.trim().toLowerCase() === activity.name.toLowerCase()))
        throw new ConflictException('Ya existe una actividad con ese nombre en esta materia.');
    }
    // Advance the course version for serializable imports waiting on this lock.
    await manager.query('UPDATE "courses" SET "id_course" = "id_course" WHERE "id_course" = $1', [
      idCourse,
    ]);
    const repository = manager.getRepository(Activity);
    const saved = await repository.save(activity);
    const persisted = await repository.findOneOrFail({
      where: { idActivity: saved.idActivity },
      relations: { gradeSchemeDetail: true },
    });
    await recordEvaluation(
      this.audit,
      manager,
      actorId,
      {
        entityType: 'ACTIVITY',
        entityId: saved.idActivity,
        context: evaluationContext(enrollment),
        before,
        after: activityState(persisted),
      },
      operationId,
    );
    return saved;
  }

  listActiveNames(idCourse: number, manager: EntityManager, excludeActivityId?: number) {
    const query = manager
      .getRepository(Activity)
      .createQueryBuilder('activity')
      .innerJoin('activity.gradeSchemeDetail', 'detail')
      .innerJoin('detail.gradeScheme', 'scheme')
      .leftJoin('scheme.assistantEnrollment', 'assistantEnrollment')
      .leftJoin('assistantEnrollment.course', 'assistantCourse')
      .leftJoin('scheme.courses', 'schemeCourse')
      .where('(assistantCourse.idCourse = :idCourse OR schemeCourse.idCourse = :idCourse)', {
        idCourse,
      })
      .andWhere('activity.isActive = :isActive', { isActive: true })
      .andWhere('activity.deletedAt IS NULL');
    if (excludeActivityId !== undefined) {
      query.andWhere('activity.idActivity != :idActivity', { idActivity: excludeActivityId });
    }
    // PostgreSQL's C locale does not lowercase accented letters. Compare names
    // consistently in JavaScript while retaining the course lock and SQL scope.
    return query.select('activity.name', 'name').getRawMany<{ name: string }>();
  }

  private readScope(
    idGradeSchemeDetail?: number,
    ownerId?: number,
  ): FindOptionsWhere<Activity> | FindOptionsWhere<Activity>[] {
    const criteria = idGradeSchemeDetail === undefined ? {} : { idGradeSchemeDetail };
    if (ownerId === undefined)
      return idGradeSchemeDetail === undefined
        ? { isActive: true }
        : { isActive: true, gradeSchemeDetail: criteria };
    const assignment = {
      role: CourseRelations.ASSISTANT,
      isActive: true,
      user: { idUser: ownerId, isActive: true },
    };
    return [
      {
        isActive: true,
        gradeSchemeDetail: { ...criteria, gradeScheme: { assistantEnrollment: assignment } },
      },
      {
        isActive: true,
        gradeSchemeDetail: {
          ...criteria,
          gradeScheme: {
            assistantEnrollment: IsNull(),
            courses: { isActive: true, enrollments: assignment },
          },
        },
      },
    ];
  }

  async getAll(ownerId?: number): Promise<Activity[]> {
    return this.activityRepository.find({
      where: this.readScope(undefined, ownerId),
      relations: {
        gradeSchemeDetail: {
          gradeItem: true,
        },
      },
      order: ACTIVITY_ORDER,
    });
  }

  async create(
    idCourse: number,
    idUser: number,
    dto: ActivityCreateDto,
    imported?: { manager: EntityManager; enrollmentId: number; operationId?: string },
  ) {
    const write = async (manager: EntityManager) => {
      const enrollments = manager.getRepository(Enrollment);
      const details = manager.getRepository(GradeSchemeDetail);
      const target = await details.findOne({
        where: { idGradeSchemeDetail: dto.gradeSchemeDetailId },
        relations: { gradeScheme: { assistantEnrollment: true } },
      });
      const ownerId = target?.gradeScheme.assistantEnrollment?.idEnrollment;
      if (!ownerId || (imported && ownerId !== imported.enrollmentId))
        throw new BadRequestException(
          'El componente de calificación no pertenece a tu configuración como auxiliar',
        );
      const enrollment = await enrollments.findOne({
        where: {
          user: {
            idUser,
          },
          course: {
            idCourse,
          },
          role: CourseRelations.ASSISTANT,
          isActive: true,
          idEnrollment: ownerId,
        },
        relations: {
          course: true,
          semester: true,
        },
      });

      if (!enrollment) {
        throw new ForbiddenException('No eres auxiliar de esta materia');
      }

      const course = await this.lockCourse(manager, idCourse);
      const detail = await details.findOne({
        lock: { mode: 'pessimistic_read', tables: ['grade_scheme_details'] },
        relations: { gradeItem: true },
        where: {
          idGradeSchemeDetail: dto.gradeSchemeDetailId,
          gradeScheme: {
            isActive: true,
            assistantEnrollment: {
              idEnrollment: enrollment.idEnrollment,
            },
          },
        },
      });

      if (!detail) {
        throw new BadRequestException(
          'El componente de calificación no pertenece a tu configuración como auxiliar',
        );
      }

      if (detail.isActive === false)
        throw new BadRequestException('El criterio está archivado y no admite nuevas actividades');

      if (detail.gradeItem && isRetiredGlobalGradeItem(detail.gradeItem))
        throw new BadRequestException(
          'El tipo de evaluación está retirado y no admite nuevas actividades',
        );

      await this.validateActivityWeight(manager, detail, dto);
      const activity = manager.getRepository(Activity).create({
        gradeSchemeDetail: detail,
        name: dto.name,
        countsTowardGrade: dto.countsTowardGrade ?? true,
        includeInReport: dto.includeInReport ?? true,
        description: dto.description,
        publicationDate: dto.publicationDate ?? null,
        dueDate: dto.dueDate,
        createdBy: idUser,
      });

      return this.saveActivity(
        manager,
        activity,
        { ...enrollment, course },
        idUser,
        null,
        imported?.operationId,
      );
    };
    return imported ? write(imported.manager) : this.activityRepository.manager.transaction(write);
  }

  async getByGradeSchemeDetail(idGradeSchemeDetail: number, ownerId?: number): Promise<Activity[]> {
    return this.activityRepository.find({
      where: this.readScope(idGradeSchemeDetail, ownerId),
      relations: {
        gradeSchemeDetail: {
          gradeItem: true,
        },
      },
      order: ACTIVITY_ORDER,
    });
  }

  private async getActivityForAssistant(
    manager: EntityManager,
    idActivity: number,
    idUser: number,
    isActive: boolean,
    locked = false,
  ): Promise<Activity> {
    const activity = await manager.getRepository(Activity).findOne({
      where: { idActivity, isActive },
      ...(locked && { lock: { mode: 'pessimistic_write', tables: ['activities'] } }),
      relations: {
        gradeSchemeDetail: {
          gradeScheme: { assistantEnrollment: { user: true, course: true } },
          ...(isActive && { gradeItem: true }),
        },
      },
    });
    if (!activity)
      throw new NotFoundException(
        isActive
          ? 'Actividad no encontrada o inactiva'
          : 'Actividad no encontrada o ya está activa',
      );
    const assistant = activity.gradeSchemeDetail.gradeScheme.assistantEnrollment;
    if (!assistant)
      throw new ForbiddenException('Esta actividad no pertenece a una configuración de auxiliar');
    if (assistant.user.idUser !== idUser)
      throw new ForbiddenException('No tienes permisos para gestionar esta actividad');
    if (!assistant.isActive || assistant.role !== CourseRelations.ASSISTANT)
      throw new ForbiddenException('La matrícula del auxiliar no está activa');
    return activity;
  }

  private async changeActivity(
    idActivity: number,
    idUser: number,
    action: 'update' | 'delete' | 'reactivate',
    dto?: ActivityUpdateDto,
  ) {
    return this.activityRepository.manager.transaction(async (manager) => {
      const active = action !== 'reactivate';
      const initial = await this.getActivityForAssistant(manager, idActivity, idUser, active);
      const owner = initial.gradeSchemeDetail.gradeScheme.assistantEnrollment!;
      await this.lockCourse(manager, owner.course.idCourse);
      await manager.getRepository(GradeSchemeDetail).findOneOrFail({
        where: { idGradeSchemeDetail: initial.gradeSchemeDetail.idGradeSchemeDetail },
        lock: {
          mode: dto?.countsTowardGrade === undefined ? 'pessimistic_read' : 'pessimistic_write',
        },
      });
      const activity = await this.getActivityForAssistant(
        manager,
        idActivity,
        idUser,
        active,
        true,
      );
      const before = activityState(activity);
      if (
        action !== 'delete' &&
        (activity.gradeSchemeDetail.isActive === false ||
          activity.gradeSchemeDetail.gradeScheme.isActive === false)
      )
        throw new BadRequestException(
          action === 'update'
            ? 'El criterio está archivado y sus actividades son históricas'
            : 'El criterio está archivado y no admite reactivar actividades',
        );
      if (action === 'delete') {
        activity.isActive = false;
        activity.deletedBy = idUser;
      } else {
        if (
          dto?.countsTowardGrade != null &&
          dto.countsTowardGrade !== activity.countsTowardGrade
        ) {
          const hasGrades = await manager.getRepository(Grade).existsBy({
            gradeSchemeDetail: {
              idGradeSchemeDetail: activity.gradeSchemeDetail.idGradeSchemeDetail,
            },
          });
          if (hasGrades)
            throw new ConflictException(
              'El criterio ya tiene notas. Cambiar esta opción afectaría el promedio.',
            );
          activity.countsTowardGrade = dto.countsTowardGrade;
        }
        if (dto?.includeInReport != null) activity.includeInReport = dto.includeInReport;
        if (dto?.name !== undefined) activity.name = dto.name;
        if (dto?.description !== undefined) activity.description = dto.description;
        if (dto?.publicationDate !== undefined) activity.publicationDate = dto.publicationDate;
        if (dto?.dueDate !== undefined) activity.dueDate = dto.dueDate;
        if (action === 'reactivate') {
          activity.isActive = true;
          activity.deletedBy = 0;
        }
        activity.updatedBy = idUser;
      }
      if (action !== 'update' || dto?.countsTowardGrade !== undefined)
        await this.validateActivityWeight(manager, activity.gradeSchemeDetail, activity);
      const context = await manager.getRepository(Enrollment).findOneOrFail({
        where: { idEnrollment: owner.idEnrollment },
        relations: { course: true, semester: true },
      });
      return this.saveActivity(manager, activity, context, idUser, before);
    });
  }

  update(idActivity: number, idUser: number, dto: ActivityUpdateDto) {
    return this.changeActivity(idActivity, idUser, 'update', dto);
  }

  delete(idActivity: number, idUser: number) {
    return this.changeActivity(idActivity, idUser, 'delete');
  }

  reactivate(idActivity: number, idUser: number) {
    return this.changeActivity(idActivity, idUser, 'reactivate');
  }
}
