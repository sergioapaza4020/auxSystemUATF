import { BadRequestException } from '@nestjs/common';
import { isAssistantGradeItem } from '@repo/grade-calculations/assistant-grade-items';
import { GradeItem } from 'src/entities/grade-items/grade-items.entity';
import { EntityManager, In } from 'typeorm';

export const normalizeEvaluationName = (name: string) =>
  name.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase().normalize('NFC');

export async function validateAssistantGradeItems(
  manager: EntityManager,
  details: readonly { gradeItem: { idGradeItem: number } }[],
  scope?: { courseId: number; semesterId: number },
): Promise<void> {
  const ids = details.map((detail) => detail.gradeItem.idGradeItem);
  if (new Set(ids).size !== ids.length) {
    throw new BadRequestException('No se puede repetir un criterio en el esquema');
  }
  const items = await manager.getRepository(GradeItem).find({
    where: { idGradeItem: In(ids) },
  });
  if (items.length !== ids.length) {
    throw new BadRequestException('Ítem de calificación inexistente o inactivo');
  }
  if (
    items.some((item) => {
      if (item.isActive === false) return true;
      return item.scopeCourseId == null
        ? !isAssistantGradeItem(item)
        : item.scopeCourseId !== scope?.courseId || item.scopeSemesterId !== scope?.semesterId;
    })
  ) {
    throw new BadRequestException(
      'El criterio seleccionado no está permitido en la configuración del auxiliar.',
    );
  }
}
