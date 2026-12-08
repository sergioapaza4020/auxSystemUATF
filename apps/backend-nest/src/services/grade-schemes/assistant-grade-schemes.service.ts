import { activeCriteria } from '@repo/grade-calculations';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { Grade } from 'src/entities/grades/grades.entity';
import { Activity } from 'src/entities/activities/activity.entity';
import { GradeItem } from 'src/entities/grade-items/grade-items.entity';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { withActiveActivities } from '@common/utils/active-activities';
import { statusFilter } from '@common/utils/status-filter';
import { isRetiredGlobalGradeItem } from '@repo/grade-calculations/assistant-grade-items';
import { Course } from 'src/entities/courses/courses.entity';
import {
  normalizeEvaluationName,
  validateAssistantGradeItems,
} from '@common/utils/assistant-grade-items';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, IsNull, QueryFailedError } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  evaluationContext,
  evaluationName,
  readScheme,
  recordEvaluation,
  schemeState,
} from './evaluation-audit';

import { CourseRelations } from '@common/enums/courseRelations';

import { GradeScheme } from 'src/entities/grade-schemes/grade-schemes.entity';
import { GradeSchemeDetail } from 'src/entities/grade-scheme-detail/grade-scheme-detail.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';

import {
  AssistantGradeSchemeCreateDto,
  AssistantGradeSchemeUpdateDto,
} from 'src/dtos/assistant-grade-schemes/assistant-grade-scheme.dto';

@Injectable()
export class AssistantGradeSchemesService {
  constructor(
    @InjectRepository(GradeScheme)
    private readonly gradeSchemeRepository: Repository<GradeScheme>,
    @InjectRepository(Enrollment)
    private readonly enrollmentRepository: Repository<Enrollment>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async getTypes(idAssistant: number, idCourse: number, idEnrollment?: number) {
    const enrollment = await this.getAssistantEnrollment(idAssistant, idCourse, idEnrollment);
    const items = await this.dataSource.getRepository(GradeItem).find({
      where: [
        { scopeCourseId: IsNull(), isActive: true },
        {
          scopeCourseId: idCourse,
          scopeSemesterId: enrollment.semester.idSemester,
          isActive: true,
        },
      ],
      order: { name: 'ASC', idGradeItem: 'ASC' },
    });
    return items.filter((item) => !isRetiredGlobalGradeItem(item));
  }

  async createType(idAssistant: number, idCourse: number, name: string, idEnrollment?: number) {
    const normalizedName = normalizeEvaluationName(name);
    if (!normalizedName)
      throw new BadRequestException('Escribe un nombre para el tipo de evaluación.');
    const duplicate = () =>
      new ConflictException('Nombre de criterio no disponible para esta configuración.');
    try {
      return await this.dataSource.transaction(async (manager) => {
        const enrollment = await this.getAssistantEnrollment(
          idAssistant,
          idCourse,
          idEnrollment,
          manager,
        );
        await manager.getRepository(Course).findOneOrFail({
          where: { idCourse },
          lock: { mode: 'pessimistic_write' },
        });
        const repository = manager.getRepository(GradeItem);
        const scopeSemesterId = enrollment.semester.idSemester;
        const items = await repository.find({
          where: [{ scopeCourseId: IsNull() }, { scopeCourseId: idCourse, scopeSemesterId }],
          withDeleted: true,
        });
        if (isRetiredGlobalGradeItem({ name })) throw duplicate();
        const matches = items.filter(
          (item) => normalizeEvaluationName(item.name) === normalizedName,
        );
        const selectable = matches.find(
          (item) => item.isActive && !item.deletedAt && !isRetiredGlobalGradeItem(item),
        );
        if (selectable)
          throw new ConflictException(
            `${selectable.name} ya existe. Puedes seleccionarlo del catálogo.`,
          );
        if (matches.length) throw duplicate();
        const item = await repository.save(
          repository.create({
            name: name.normalize('NFC').trim().replace(/\s+/gu, ' '),
            normalizedName,
            scopeCourseId: idCourse,
            scopeSemesterId,
            createdBy: idAssistant,
          }),
        );
        await recordEvaluation(this.audit, manager, idAssistant, {
          entityType: 'GRADE_ITEM',
          entityId: item.idGradeItem,
          context: evaluationContext(enrollment),
          before: null,
          after: { ...evaluationName(item.name), isActive: item.isActive },
        });
        return item;
      });
    } catch (error) {
      const driver: unknown = error instanceof QueryFailedError ? error.driverError : null;
      if (
        driver &&
        typeof driver === 'object' &&
        'constraint' in driver &&
        driver.constraint === 'uq_grade_item_context_name'
      )
        throw duplicate();
      throw error;
    }
  }

  async getMyScheme(
    idAssistant: number,
    idCourse: number,
    idEnrollment?: number,
    status = RecordStatus.ACTIVE,
  ) {
    const enrollment = await this.getAssistantEnrollment(idAssistant, idCourse, idEnrollment);

    const scheme = await this.gradeSchemeRepository.findOne({
      where: {
        assistantEnrollment: {
          idEnrollment: enrollment.idEnrollment,
        },
        ...statusFilter(status),
      },
      relations: {
        assistantEnrollment: true,
        details: {
          gradeItem: true,
          activities: true,
        },
      },
    });

    return this.withHistory(this.gradeSchemeRepository.manager, scheme);
  }

  async create(
    idAssistant: number,
    idCourse: number,
    dto: AssistantGradeSchemeCreateDto,
    idEnrollment?: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const enrollment = await this.getAssistantEnrollment(
        idAssistant,
        idCourse,
        idEnrollment,
        manager,
      );
      await manager.getRepository(Enrollment).findOneOrFail({
        where: { idEnrollment: enrollment.idEnrollment },
        lock: { mode: 'pessimistic_write' },
      });

      const existingScheme = await manager.getRepository(GradeScheme).findOne({
        where: {
          assistantEnrollment: {
            idEnrollment: enrollment.idEnrollment,
          },
        },
      });

      if (existingScheme) {
        throw new ConflictException('Este auxiliar ya tiene una configuración para esta materia');
      }

      this.validatePercentages(dto);
      await validateAssistantGradeItems(
        manager,
        dto.details,
        enrollment.semester && {
          courseId: idCourse,
          semesterId: enrollment.semester.idSemester,
        },
      );
      const gradeSchemeRepository = manager.getRepository(GradeScheme);
      const detailRepository = manager.getRepository(GradeSchemeDetail);

      const scheme = gradeSchemeRepository.create({
        name: dto.name ?? 'Configuración del auxiliar',
        description: dto.description ?? undefined,
        assistantPercentage: dto.assistantPercentage,
        attendanceEnabled: dto.attendanceEnabled ?? true,
        practicesEnabled: dto.practicesEnabled ?? true,
        assistantEnrollment: enrollment,
      });

      await gradeSchemeRepository.save(scheme);

      const details = dto.details.map((detail, index) =>
        detailRepository.create({
          gradeScheme: scheme,
          gradeItem: {
            idGradeItem: detail.gradeItem.idGradeItem,
          },
          percentage: detail.percentage,
          permissionWeight: detail.permissionWeight ?? 1,
          order: index + 1,
        }),
      );

      await detailRepository.save(details);
      const persisted = await readScheme(manager, scheme.idGradeScheme);
      await recordEvaluation(this.audit, manager, idAssistant, {
        entityType: 'GRADE_SCHEME',
        entityId: scheme.idGradeScheme,
        context: evaluationContext(enrollment),
        before: null,
        after: schemeState(persisted),
      });

      return this.withHistory(
        manager,
        await gradeSchemeRepository.findOne({
          where: {
            idGradeScheme: scheme.idGradeScheme,
          },
          relations: {
            assistantEnrollment: true,
            details: {
              gradeItem: true,
              activities: true,
            },
          },
        }),
      );
    });
  }

  async update(
    idAssistant: number,
    idAssistantGradeScheme: number,
    dto: AssistantGradeSchemeUpdateDto,
  ) {
    this.validatePercentages(dto);

    return this.dataSource.transaction(async (manager) => {
      const scheme = await manager.getRepository(GradeScheme).findOne({
        where: {
          idGradeScheme: idAssistantGradeScheme,
          assistantEnrollment: {
            isActive: true,
            role: CourseRelations.ASSISTANT,
            user: {
              idUser: idAssistant,
            },
          },
          isActive: true,
        },
        lock: { mode: 'pessimistic_write', tables: ['grade_schemes'] },
        relations: {
          assistantEnrollment: { course: true, semester: true },
        },
      });

      if (!scheme) {
        throw new NotFoundException('Configuración del auxiliar no encontrada');
      }

      if (dto.expectedUpdatedAt && scheme.updatedAt.toISOString() !== dto.expectedUpdatedAt)
        throw new ConflictException('La configuración cambió. Vuelve a abrirla antes de guardar.');
      const owner = scheme.assistantEnrollment;
      const gradeSchemeRepository = manager.getRepository(GradeScheme);
      const detailRepository = manager.getRepository(GradeSchemeDetail);

      const existing = await detailRepository
        .createQueryBuilder('detail')
        .leftJoinAndSelect('detail.gradeItem', 'item')
        .where('detail.id_grade_scheme = :id', { id: scheme.idGradeScheme })
        .orderBy('detail.idGradeSchemeDetail', 'ASC')
        .setLock('pessimistic_write', undefined, ['detail'])
        .getMany();
      await validateAssistantGradeItems(
        manager,
        dto.details,
        owner?.course &&
          owner.semester && {
            courseId: owner.course.idCourse,
            semesterId: owner.semester.idSemester,
          },
        new Set(activeCriteria(existing).map(({ gradeItem }) => gradeItem.idGradeItem)),
      );
      const before = schemeState(await readScheme(manager, idAssistantGradeScheme));
      if (
        new Set(existing.map((detail) => detail.gradeItem.idGradeItem)).size !== existing.length
      ) {
        throw new ConflictException(
          'El esquema tiene criterios duplicados. Revísalos antes de editarlo.',
        );
      }
      const kept = new Set(dto.details.map((detail) => detail.gradeItem.idGradeItem));
      const deactivations = new Set(dto.deactivateDetailIds ?? []);
      if (
        [...deactivations].some(
          (id) =>
            !existing.some(
              (detail) =>
                detail.idGradeSchemeDetail === id &&
                detail.isActive !== false &&
                !kept.has(detail.gradeItem.idGradeItem),
            ),
        )
      ) {
        throw new BadRequestException(
          'La desactivación debe corresponder a un criterio activo retirado de esta configuración',
        );
      }
      if (
        existing.some(
          (detail) => detail.isActive === false && kept.has(detail.gradeItem.idGradeItem),
        )
      ) {
        throw new BadRequestException(
          'Un criterio archivado no puede reactivarse desde este formulario',
        );
      }
      const removed = activeCriteria(existing).filter(
        (detail) => !kept.has(detail.gradeItem.idGradeItem),
      );
      for (const detail of removed) {
        const impact = await this.getImpact(
          manager,
          detail,
          scheme.assistantEnrollment!.idEnrollment,
        );
        if (impact.hasAcademicData && !deactivations.has(detail.idGradeSchemeDetail)) {
          throw new ConflictException({
            message: `El criterio «${detail.gradeItem.name}» no puede eliminarse porque tiene datos registrados. Desactívalo y redistribuye su porcentaje.`,
            detailId: detail.idGradeSchemeDetail,
            ...impact,
          });
        }
      }
      const details: GradeSchemeDetail[] = [];
      for (const [index, input] of dto.details.entries()) {
        let detail = existing.find(
          (item) => item.gradeItem.idGradeItem === input.gradeItem.idGradeItem,
        );
        if (!detail) {
          const item = await manager
            .getRepository(GradeItem)
            .findOne({ where: { idGradeItem: input.gradeItem.idGradeItem, isActive: true } });
          if (!item)
            throw new BadRequestException(
              'No encontramos un criterio de calificación activo con esos datos.',
            );
          detail = detailRepository.create({ gradeScheme: scheme, gradeItem: item });
        }
        if (input.percentage > 0 && Number(detail.percentage) === 0 && detail.idGradeSchemeDetail) {
          const activities = manager.getRepository(Activity);
          const where = {
            gradeSchemeDetail: { idGradeSchemeDetail: detail.idGradeSchemeDetail },
            isActive: true,
          };
          if (
            (await activities.existsBy({ ...where, countsTowardGrade: false })) &&
            !(await activities.existsBy({ ...where, countsTowardGrade: true }))
          )
            throw new BadRequestException(
              'Un criterio con solo actividades informativas debe tener ponderación 0%.',
            );
        }
        detail.percentage = input.percentage;
        detail.permissionWeight = input.permissionWeight ?? detail.permissionWeight ?? 1;
        detail.order = index + 1;
        details.push(detail);
      }
      scheme.name = dto.name ?? scheme.name;
      scheme.description = dto.description ?? scheme.description;
      scheme.assistantPercentage = dto.assistantPercentage;
      scheme.attendanceEnabled = dto.attendanceEnabled ?? scheme.attendanceEnabled;
      scheme.practicesEnabled = dto.practicesEnabled ?? scheme.practicesEnabled;
      scheme.updatedBy = idAssistant;
      scheme.updatedAt = new Date(Math.max(Date.now(), (scheme.updatedAt?.getTime() ?? 0) + 1));
      await gradeSchemeRepository.save(scheme);
      for (const detail of removed) {
        if (deactivations.has(detail.idGradeSchemeDetail)) {
          detail.isActive = false;
          detail.archivedAt = new Date();
          await detailRepository.save(detail);
        } else {
          await detailRepository.delete(detail.idGradeSchemeDetail);
        }
      }
      await detailRepository.save(details);
      const persisted = await readScheme(manager, idAssistantGradeScheme);
      await recordEvaluation(this.audit, manager, idAssistant, {
        entityType: 'GRADE_SCHEME',
        entityId: idAssistantGradeScheme,
        context: evaluationContext(persisted.assistantEnrollment),
        before,
        after: schemeState(persisted),
      });

      return this.withHistory(
        manager,
        await gradeSchemeRepository.findOne({
          where: {
            idGradeScheme: scheme.idGradeScheme,
          },
          relations: {
            assistantEnrollment: true,
            details: {
              gradeItem: true,
              activities: true,
            },
          },
        }),
      );
    });
  }

  private async getImpact(manager: EntityManager, detail: GradeSchemeDetail, enrollmentId: number) {
    const where = { gradeSchemeDetail: { idGradeSchemeDetail: detail.idGradeSchemeDetail } };
    const activityCount = await manager.getRepository(Activity).count({ where, withDeleted: true });
    const gradeCount = await manager.getRepository(Grade).countBy(where);
    const attendanceSessionCount = detail.gradeItem.name
      .trim()
      .toLocaleLowerCase()
      .includes('asistencia')
      ? await manager
          .getRepository(AttendanceSession)
          .countBy({ assistantEnrollment: { idEnrollment: enrollmentId } })
      : 0;
    return {
      activityCount,
      gradeCount,
      attendanceSessionCount,
      hasAcademicData: activityCount + gradeCount + attendanceSessionCount > 0,
    };
  }

  private async withHistory(manager: EntityManager, scheme: GradeScheme | null) {
    if (!scheme) return null;
    withActiveActivities(scheme);
    const archivedDetails = (scheme.details ?? []).filter((detail) => detail.isActive === false);
    const details = await Promise.all(
      activeCriteria(scheme.details ?? []).map(async (detail) => ({
        ...detail,
        ...(await this.getImpact(manager, detail, scheme.assistantEnrollment?.idEnrollment ?? 0)),
      })),
    );
    return { ...scheme, details, archivedDetails };
  }

  private async getAssistantEnrollment(
    idAssistant: number,
    idCourse: number,
    idEnrollment?: number,
    manager?: EntityManager,
  ) {
    const matches = await (manager?.getRepository(Enrollment) ?? this.enrollmentRepository).find({
      where: {
        ...(idEnrollment === undefined ? {} : { idEnrollment }),
        user: { idUser: idAssistant },
        course: { idCourse },
        role: CourseRelations.ASSISTANT,
        isActive: true,
      },
      relations: { course: true, semester: true },
    });
    if (!matches.length) throw new ForbiddenException('No eres auxiliar de esta materia');
    if (matches.length > 1)
      throw new ConflictException('Selecciona la matrícula y el semestre del auxiliar.');
    return matches[0];
  }

  private validatePercentages(dto: AssistantGradeSchemeCreateDto | AssistantGradeSchemeUpdateDto) {
    if (
      new Set(dto.details.map((detail) => detail.gradeItem.idGradeItem)).size !== dto.details.length
    ) {
      throw new BadRequestException('Cada criterio puede aparecer una sola vez en el esquema.');
    }
    if (
      dto.details.some(
        (detail) =>
          !Number.isInteger(detail.percentage) || detail.percentage < 0 || detail.percentage > 100,
      )
    ) {
      throw new BadRequestException(
        'Los porcentajes de los criterios deben ser enteros entre 0 y 100',
      );
    }
    const totalPercentage = dto.details.reduce((sum, detail) => sum + detail.percentage, 0);

    if (totalPercentage !== 100) {
      throw new BadRequestException(
        'El porcentaje de los elementos del auxiliar debe sumar exactamente 100%.',
      );
    }

    if (dto.assistantPercentage > 100) {
      throw new BadRequestException('El porcentaje del auxiliar no puede superar el 100%.');
    }
  }

  private async setActive(idAssistant: number, idGradeScheme: number, isActive: boolean) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(GradeScheme);
      const scheme = await repository.findOne({
        lock: { mode: 'pessimistic_write', tables: ['grade_schemes'] },
        where: {
          idGradeScheme,
          assistantEnrollment: {
            user: { idUser: idAssistant },
            role: CourseRelations.ASSISTANT,
            isActive: true,
          },
        },
      });
      if (!scheme || scheme.isActive === isActive)
        throw new NotFoundException('Configuración del auxiliar no encontrada');
      const before = schemeState(await readScheme(manager, idGradeScheme));
      scheme.isActive = isActive;
      const saved = await repository.save(scheme);
      const persisted = await readScheme(manager, idGradeScheme);
      await recordEvaluation(this.audit, manager, idAssistant, {
        entityType: 'GRADE_SCHEME',
        entityId: idGradeScheme,
        context: evaluationContext(persisted.assistantEnrollment),
        before,
        after: schemeState(persisted),
      });
      return saved;
    });
  }

  async delete(idAssistant: number, idGradeScheme: number) {
    return this.setActive(idAssistant, idGradeScheme, false);
  }

  async reactivate(idAssistant: number, idGradeScheme: number) {
    return this.setActive(idAssistant, idGradeScheme, true);
  }
}
