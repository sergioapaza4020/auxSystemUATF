import { isRetiredGlobalGradeItem } from '@repo/grade-calculations/assistant-grade-items';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { statusFilter } from '@common/utils/status-filter';
import { GradeItemUpdateDto } from 'src/dtos/grade-items/grade-items-update.dto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GradeItemCreateDto } from 'src/dtos/grade-items/grade-items.dto';
import { GradeItem } from 'src/entities/grade-items/grade-items.entity';
import { IsNull, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { evaluationName, recordEvaluation } from '../grade-schemes/evaluation-audit';

@Injectable()
export class GradeItemsService {
  constructor(
    @InjectRepository(GradeItem)
    private readonly gradeItemRepository: Repository<GradeItem>,
    private readonly audit: AuditService,
  ) {}

  async getAll(status: RecordStatus = RecordStatus.ACTIVE): Promise<GradeItem[]> {
    return this.gradeItemRepository.find({
      where: { ...statusFilter(status), scopeCourseId: IsNull() },
    });
  }

  async create(gradeItemCreateDto: GradeItemCreateDto, authorId: number) {
    if (isRetiredGlobalGradeItem(gradeItemCreateDto))
      throw new BadRequestException('Este tipo de evaluación está retirado');
    return this.gradeItemRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(GradeItem);
      if (
        await repository.findOne({
          where: { name: gradeItemCreateDto.name, scopeCourseId: IsNull() },
        })
      )
        throw new BadRequestException('Ya existe un criterio de calificación con estos datos.');
      const created = await repository.save(
        repository.create({ name: gradeItemCreateDto.name, createdBy: authorId }),
      );
      const persisted = await repository.findOneOrFail({
        where: { idGradeItem: created.idGradeItem },
      });
      await recordEvaluation(this.audit, manager, authorId, {
        entityType: 'GRADE_ITEM',
        entityId: persisted.idGradeItem,
        before: null,
        after: { ...evaluationName(persisted.name), isActive: persisted.isActive },
      });
      return created;
    });
  }

  async getOneById(idGradeItem: number): Promise<GradeItem | null> {
    return this.gradeItemRepository.findOne({
      where: { idGradeItem, isActive: true, scopeCourseId: IsNull() },
    });
  }

  async getOneByName(name: string): Promise<GradeItem | null> {
    return this.gradeItemRepository.findOne({
      where: { name, isActive: true, scopeCourseId: IsNull() },
    });
  }

  delete(idGradeItem: number, actorId: number) {
    return this.change(idGradeItem, actorId, true, { isActive: false });
  }

  reactivate(idGradeItem: number, actorId: number) {
    return this.change(idGradeItem, actorId, false, { isActive: true });
  }

  update(idGradeItem: number, dto: GradeItemUpdateDto, actorId: number) {
    return this.change(idGradeItem, actorId, true, dto);
  }

  private async change(
    idGradeItem: number,
    actorId: number,
    isActive: boolean,
    changes: GradeItemUpdateDto & { isActive?: boolean },
  ) {
    return this.gradeItemRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(GradeItem);
      const record = await repository.findOne({
        where: { idGradeItem, isActive, scopeCourseId: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!record) throw new BadRequestException('No encontramos el criterio de calificación.');
      const before = { ...evaluationName(record.name), isActive: record.isActive };
      const { name } = changes;
      if (
        (changes.isActive === true && isRetiredGlobalGradeItem(record)) ||
        (name !== undefined && isRetiredGlobalGradeItem({ name }))
      )
        throw new BadRequestException('Este tipo de evaluación está retirado');
      if (name !== undefined) {
        const duplicate = await repository.findOne({ where: { name, scopeCourseId: IsNull() } });
        if (duplicate && duplicate.idGradeItem !== idGradeItem)
          throw new BadRequestException('Ya existe un criterio de calificación con estos datos.');
      }
      repository.merge(record, changes, name === undefined ? {} : { name });
      const saved = await repository.save(record);
      const persisted = await repository.findOneOrFail({ where: { idGradeItem } });
      await recordEvaluation(this.audit, manager, actorId, {
        entityType: 'GRADE_ITEM',
        entityId: idGradeItem,
        before,
        after: { ...evaluationName(persisted.name), isActive: persisted.isActive },
      });
      return saved;
    });
  }
}
