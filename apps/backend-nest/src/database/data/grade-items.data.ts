import { GradeItem } from 'src/entities/grade-items/grade-items.entity';
import { DeepPartial } from 'typeorm';

export const gradeItemsData: DeepPartial<GradeItem>[] = [
  {
    name: 'Prácticas',
  },
  {
    name: 'Laboratorio',
  },

  {
    name: 'Asistencias',
  },
  {
    name: 'Prácticas',
  },
  {
    name: 'Participación',
  },
];
