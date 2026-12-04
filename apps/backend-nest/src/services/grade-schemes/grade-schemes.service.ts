import { GradeSchemeQueryDto } from 'src/dtos/grade-schemes/grade-scheme-query.dto';
import { statusFilter } from '@common/utils/status-filter';
import { CourseRelations } from '@common/enums/courseRelations';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GradeSchemeUpdateDto } from 'src/dtos/grade-schemes/grade-scheme-update.dto';
import { GradeSchemeCreateDto } from 'src/dtos/grade-schemes/grade-schemes.dto';
import { Course } from 'src/entities/courses/courses.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { GradeSchemeDetail } from 'src/entities/grade-scheme-detail/grade-scheme-detail.entity';
import { GradeScheme } from 'src/entities/grade-schemes/grade-schemes.entity';
import { Repository, DataSource, In } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import {
  evaluationContext,
  readScheme,
  recordEvaluation,
  schemeContext,
  schemeState,
} from './evaluation-audit';
import { Activity } from 'src/entities/activities/activity.entity';
import { Grade } from 'src/entities/grades/grades.entity';

@Injectable()
export class GradeSchemesService {
  constructor(
    @InjectRepository(GradeScheme)
    private readonly gradeSchemeRepository: Repository<GradeScheme>,

    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async getAll(): Promise<GradeScheme[]> {
    return this.gradeSchemeRepository.find({
      relations: {
        details: {
          gradeItem: true,
        },
      },
    });
  }

  async getPage(query: GradeSchemeQueryDto) {
    const { page = 1, limit = 5, search, sortBy = 'idGradeScheme', sortOrder = 'DESC' } = query;
    const qb = this.gradeSchemeRepository
      .createQueryBuilder('scheme')
      .leftJoinAndSelect('scheme.details', 'detail')
      .leftJoinAndSelect('detail.gradeItem', 'gradeItem')
      .where(statusFilter(query.status));
    if (search?.trim())
      qb.andWhere('(scheme.name ILIKE :search OR scheme.description ILIKE :search)', {
        search: `%${search.trim()}%`,
      });
    qb.orderBy(`scheme.${sortBy}`, sortOrder);
    if (sortBy !== 'idGradeScheme') qb.addOrderBy('scheme.idGradeScheme', 'DESC');
    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(gradeSchemeCreateDto: GradeSchemeCreateDto, actorId: number) {
    return this.dataSource.transaction(async (manager) => {
      const schemes = manager.getRepository(GradeScheme);
      const items = manager.getRepository(GradeSchemeDetail);
      const gradeScheme = await schemes.findOne({
        where: { name: gradeSchemeCreateDto.name },
      });

      if (gradeScheme)
        throw new BadRequestException('Ya existe un esquema de calificaciones con estos datos.');

      const newGradeScheme = schemes.create({
        name: gradeSchemeCreateDto.name,
        description: gradeSchemeCreateDto.description,
      });

      const totalPercentage = gradeSchemeCreateDto.details.reduce(
        (sum, detail) => sum + detail.percentage,
        0,
      );

      if (totalPercentage !== 100)
        throw new BadRequestException('La ponderación del esquema debe sumar 100 %.');

      newGradeScheme.name = gradeSchemeCreateDto.name ?? '';
      newGradeScheme.description = gradeSchemeCreateDto.description ?? '';

      await schemes.save(newGradeScheme);

      const details = gradeSchemeCreateDto.details.map((detail, idx) =>
        items.create({
          gradeScheme: newGradeScheme,
          gradeItem: {
            idGradeItem: detail.gradeItem.idGradeItem,
          },
          percentage: detail.percentage,
          permissionWeight: detail.permissionWeight ?? 1,
          order: idx + 1,
        }),
      );

      await items.save(details);

      newGradeScheme.details = details;

      await schemes.save(newGradeScheme);

      const persisted = await readScheme(manager, newGradeScheme.idGradeScheme);
      await recordEvaluation(this.audit, manager, actorId, {
        entityType: 'GRADE_SCHEME',
        entityId: newGradeScheme.idGradeScheme,
        before: null,
        after: schemeState(persisted),
      });
      return newGradeScheme;
    });
  }

  async getOneById(idGradeScheme: number) {
    return this.gradeSchemeRepository.findOne({
      where: { idGradeScheme, isActive: true },
      relations: {
        details: {
          gradeItem: true,
        },
      },
    });
  }

  async getOneByName(name: string): Promise<GradeScheme | null> {
    return this.gradeSchemeRepository.findOne({
      where: { name, isActive: true },
      relations: {
        details: {
          gradeItem: true,
        },
      },
    });
  }

  async createForAssistant(idCourse: number, idUser: number, dto: GradeSchemeCreateDto) {
    return this.dataSource.transaction(async (manager) => {
      const enrollment = await manager.getRepository(Enrollment).findOne({
        where: {
          user: {
            idUser,
          },
          course: {
            idCourse,
          },
          role: CourseRelations.ASSISTANT,
          isActive: true,
        },
        relations: {
          semester: true,
          course: {
            gradeScheme: true,
          },
        },
      });

      if (!enrollment) {
        throw new ForbiddenException('No eres auxiliar de esta materia');
      }

      const courses = manager.getRepository(Course);
      await courses.findOneOrFail({ where: { idCourse }, lock: { mode: 'pessimistic_write' } });
      const course = await courses.findOneOrFail({
        where: { idCourse },
        relations: { gradeScheme: true },
      });
      if (course.gradeScheme) {
        throw new ConflictException('Esta materia ya tiene un esquema de notas');
      }

      const totalPercentage = dto.details.reduce((sum, detail) => sum + detail.percentage, 0);

      if (totalPercentage !== 100) {
        throw new BadRequestException('La ponderación del esquema debe sumar 100 %.');
      }

      const gradeSchemeRepository = manager.getRepository(GradeScheme);

      const gradeSchemeDetailRepository = manager.getRepository(GradeSchemeDetail);

      const gradeScheme = gradeSchemeRepository.create({
        name: dto.name,
        description: dto.description,
      });

      await gradeSchemeRepository.save(gradeScheme);

      const details = dto.details.map((detail, index) =>
        gradeSchemeDetailRepository.create({
          gradeScheme,
          gradeItem: {
            idGradeItem: detail.gradeItem.idGradeItem,
          },
          percentage: detail.percentage,
          permissionWeight: detail.permissionWeight ?? 1,
          order: index + 1,
        }),
      );

      await gradeSchemeDetailRepository.save(details);

      course.gradeScheme = gradeScheme;

      await courses.save(course);
      const assigned = await courses.findOneOrFail({
        where: { idCourse },
        relations: { gradeScheme: true },
      });
      const persisted = await readScheme(manager, gradeScheme.idGradeScheme);
      const correlationId = randomUUID();
      const context = evaluationContext({ ...enrollment, course: assigned });
      await recordEvaluation(
        this.audit,
        manager,
        idUser,
        {
          entityType: 'GRADE_SCHEME',
          entityId: gradeScheme.idGradeScheme,
          context,
          before: null,
          after: schemeState(persisted),
        },
        undefined,
        correlationId,
      );
      await recordEvaluation(
        this.audit,
        manager,
        idUser,
        {
          entityType: 'COURSE_GRADE_SCHEME',
          entityId: idCourse,
          context,
          before: { gradeSchemeId: null },
          after: { gradeSchemeId: assigned.gradeScheme.idGradeScheme },
        },
        undefined,
        correlationId,
      );

      return gradeSchemeRepository.findOne({
        where: {
          idGradeScheme: gradeScheme.idGradeScheme,
        },
        relations: {
          details: {
            gradeItem: true,
          },
        },
      });
    });
  }

  async update(
    idGradeScheme: number,
    gradeSchemeUpdateDto: GradeSchemeUpdateDto,
    actorId: number,
  ): Promise<GradeScheme | null> {
    return await this.dataSource.transaction(async (manager) => {
      const gradeSchemeRepository = manager.getRepository(GradeScheme);
      const gradeSchemeDetailRepository = manager.getRepository(GradeSchemeDetail);

      const root = await gradeSchemeRepository.findOne({
        where: { idGradeScheme, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!root) throw new BadRequestException('No encontramos el esquema de calificaciones.');
      const gradeScheme = await gradeSchemeRepository.findOne({
        where: { idGradeScheme, isActive: true },
        relations: { assistantEnrollment: true },
      });

      if (!gradeScheme)
        throw new BadRequestException('No encontramos el esquema de calificaciones.');
      if (!gradeSchemeUpdateDto.details)
        throw new BadRequestException(
          'No encontramos los criterios del esquema de calificaciones.',
        );

      if (gradeScheme.assistantEnrollment) {
        throw new BadRequestException(
          'Edita esta configuración desde el formulario del auxiliar para preservar su historial',
        );
      }

      const totalPercentage = gradeSchemeUpdateDto.details.reduce(
        (sum, detail) => sum + detail.percentage,
        0,
      );

      if (totalPercentage !== 100)
        throw new BadRequestException('La ponderación del esquema debe sumar 100 %.');

      const existing = await gradeSchemeDetailRepository
        .createQueryBuilder('detail')
        .leftJoinAndSelect('detail.gradeItem', 'item')
        .where('detail.id_grade_scheme = :id', { id: idGradeScheme })
        .orderBy('detail.idGradeSchemeDetail', 'ASC')
        .setLock('pessimistic_write', undefined, ['detail'])
        .getMany();
      const before = schemeState(await readScheme(manager, idGradeScheme));
      const remaining = [...existing];
      const details = gradeSchemeUpdateDto.details.map((input, index) => {
        const previous = remaining.findIndex(
          (detail) => detail.gradeItem.idGradeItem === input.gradeItem.idGradeItem,
        );
        const detail =
          previous === -1
            ? gradeSchemeDetailRepository.create({
                gradeScheme,
                gradeItem: { idGradeItem: input.gradeItem.idGradeItem },
              })
            : remaining.splice(previous, 1)[0];
        detail.percentage = input.percentage;
        detail.permissionWeight = input.permissionWeight ?? 1;
        detail.order = index + 1;
        return detail;
      });
      if (remaining.length) {
        const where = {
          gradeSchemeDetail: {
            idGradeSchemeDetail: In(remaining.map((detail) => detail.idGradeSchemeDetail)),
          },
        };
        if (
          (await manager.getRepository(Grade).existsBy(where)) ||
          (await manager.getRepository(Activity).exists({ where, withDeleted: true }))
        )
          throw new ConflictException(
            'No puedes retirar criterios que tienen notas o actividades registradas.',
          );
        await gradeSchemeDetailRepository.delete(
          remaining.map((detail) => detail.idGradeSchemeDetail),
        );
      }
      gradeScheme.name = gradeSchemeUpdateDto.name ?? '';
      gradeScheme.description = gradeSchemeUpdateDto.description ?? '';
      await gradeSchemeRepository.save(gradeScheme);
      await gradeSchemeDetailRepository.save(details);
      const persisted = await readScheme(manager, idGradeScheme);
      await recordEvaluation(this.audit, manager, actorId, {
        entityType: 'GRADE_SCHEME',
        entityId: persisted.idGradeScheme,
        context: schemeContext(persisted),
        before,
        after: schemeState(persisted),
      });
      return await gradeSchemeRepository.findOne({
        where: { idGradeScheme },
        relations: {
          details: { gradeItem: true },
        },
      });
    });
  }

  delete(idGradeScheme: number, actorId: number) {
    return this.setActive(idGradeScheme, actorId, false);
  }

  reactivate(idGradeScheme: number, actorId: number) {
    return this.setActive(idGradeScheme, actorId, true);
  }

  private async setActive(idGradeScheme: number, actorId: number, isActive: boolean) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(GradeScheme);
      const scheme = await repository.findOne({
        where: { idGradeScheme },
        lock: { mode: 'pessimistic_write' },
      });
      if (!scheme || scheme.isActive === isActive)
        throw new BadRequestException('No encontramos el esquema de calificaciones.');
      const before = schemeState(await readScheme(manager, idGradeScheme));
      scheme.isActive = isActive;
      const saved = await repository.save(scheme);
      const persisted = await readScheme(manager, idGradeScheme);
      await recordEvaluation(this.audit, manager, actorId, {
        entityType: 'GRADE_SCHEME',
        entityId: persisted.idGradeScheme,
        context: schemeContext(persisted),
        before,
        after: schemeState(persisted),
      });
      return saved;
    });
  }
}
