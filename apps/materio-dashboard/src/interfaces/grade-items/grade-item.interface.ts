export interface IGradeItem {
  idGradeItem: number;
  name: string;
  scopeCourseId?: number | null;
  isActive: boolean;
}

export type IGradeItemWrite = Pick<IGradeItem, 'name'>;
