export interface StudentGradeSummaryDto {
  scheme: {
    idGradeScheme: number;
    assistantPercentage: number;
    details: {
      idGradeSchemeDetail: number;
      name: string;
      percentage: number;
      maximumScore: number;
      permissionWeight: number;
    }[];
  } | null;
  students: {
    idEnrollment: number;
    details: {
      idGradeSchemeDetail: number;
      rawScore: number | null;
      weightedScore: number | null;
    }[];
    totalRaw: number | null;
    assistantContribution: number | null;
  }[];
}

export interface IndividualStudentGradeSummaryDto {
  scheme: StudentGradeSummaryDto['scheme'];
  student: StudentGradeSummaryDto['students'][number];
}
