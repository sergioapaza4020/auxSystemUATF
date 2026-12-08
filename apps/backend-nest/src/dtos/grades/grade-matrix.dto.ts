export interface GradeMatrixDto {
  meta?: { page: number; limit: number; total: number; totalPages: number };
  enrollment: {
    idEnrollment: number;
    idCourse: number;
    code: string;
    name: string;
    group: number;
    assistantName: string;
  };
  scheme: { idGradeScheme: number; assistantPercentage: number } | null;
  criteria: {
    idGradeSchemeDetail: number;
    name: string;
    percentage: number;
    activityCount: number;
  }[];
  detail: {
    idGradeSchemeDetail: number;
    name: string;
    percentage: number;
    registrationDisabled?: boolean;
  } | null;
  activities: {
    idActivity: number;
    name: string;
    dueDate: string;
    publicationDate: string | null;
    countsTowardGrade?: boolean;
    includeInReport?: boolean;
    description: string | null;
  }[];
  students: {
    idEnrollment: number;
    name: string;
    lastname: string;
    ci: string | null;
    ru: string | null;
  }[];
  grades: { idGrade: number; enrollmentId: number; activityId: number; score: number }[];
}
