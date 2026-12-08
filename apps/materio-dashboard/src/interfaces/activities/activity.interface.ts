export interface IActivity {
  idActivity: number;
  isActive: boolean;
  countsTowardGrade?: boolean;
  includeInReport?: boolean;
  name: string;
  description?: string;
  dueDate: string;
  publicationDate?: string | null;
}
