export const REPORT_TEMPLATE_VERSION = 1;

export const reportTemplates = {
  label: 'rotulado.docx',
  letter: 'carta-presentacion.docx',
  dsa: 'informe-dsa.docx',
  final: 'informe-final-auxiliatura.docx',
} as const;
export type ReportDocumentType = keyof typeof reportTemplates;

export type DocumentText = string | null;
export interface DocumentIdentity {
  subject: DocumentText;
  code: DocumentText;
  group: number | null;
  period: DocumentText;
  year: number | null;
  assistant: DocumentText;
  teacher: DocumentText;
}

export interface DocumentClass {
  sessionId: number;
  date: string;
  topic: DocumentText;
  activity: DocumentText;
  durationMinutes: number | null;
  excluded: boolean;
  observation: DocumentText;
}
export interface DocumentStudent {
  enrollmentId: number;
  name: string;
  ci: DocumentText;
  ru: DocumentText;
  criteria: readonly {
    id: number;
    rawScore: number | null;
    weightedScore: number | null;
  }[];
  final: number | null;
}
export interface DocumentCriterion {
  id: number;
  name: string;
  percentage: number;
  maximumScore: number;
  permissionWeight?: number;
}
export interface DocumentGrades {
  assistantPercentage: number;
  criteria: readonly DocumentCriterion[];
  students: readonly DocumentStudent[];
}
export interface DocumentSchedule {
  day: DocumentText;
  start: DocumentText;
  end: DocumentText;
  room: DocumentText;
  modality: DocumentText;
}
export interface DocumentReportStudent {
  enrollmentId: number;
  student: string;
  ci: DocumentText;
  ru: DocumentText;
}
export interface DocumentPracticeActivity {
  activityId: number;
  activity: string;
  date: string | null;
}
export interface DocumentPracticeStudent extends DocumentReportStudent {
  scores: readonly (number | null)[];
  percentage: number | null;
  weightedScore: number | null;
}
export interface DocumentPracticeTable {
  activities: readonly DocumentPracticeActivity[];
  students: readonly DocumentPracticeStudent[];
}
export interface DocumentAttendanceSession {
  sessionId: number;
  date: string;
  counted: boolean;
}
export interface DocumentAttendanceStudent extends DocumentReportStudent {
  statuses: readonly ('PRESENT' | 'ABSENT' | 'EXCUSED' | null)[];
  percentage: number | null;
  weightedScore: number | null;
}
export interface DocumentAttendanceTable {
  sessions: readonly DocumentAttendanceSession[];
  students: readonly DocumentAttendanceStudent[];
}

interface BaseDocument {
  version: typeof REPORT_TEMPLATE_VERSION;
  identity: DocumentIdentity;
}

export type ReportDocument =
  | (BaseDocument & { type: 'label'; career: DocumentText })
  | (BaseDocument & {
      type: 'letter';
      deliveryDate: DocumentText;
      ci: DocumentText;
      ru: DocumentText;
      career: DocumentText;
      recipient: DocumentText;
      recipientTitle: DocumentText;
    })
  | (BaseDocument & {
      type: 'dsa';
      career?: DocumentText;
      studentCount: number;
      attendanceAverage: number | null;
      plannedClasses: number | null;
      classes: readonly DocumentClass[];
      grades: DocumentGrades | null;
    })
  | (BaseDocument & {
      type: 'final';
      career?: DocumentText;
      suspensions?: DocumentText;
      communication?: DocumentText;
      platform?: DocumentText;
      schedules: readonly DocumentSchedule[];
      classes: readonly DocumentClass[];
      grades: DocumentGrades | null;
      practices: DocumentPracticeTable | null;
      attendance: DocumentAttendanceTable | null;
    });

export type TemplateIssueKind =
  | 'MISSING_REQUIRED'
  | 'OPTIONAL_EMPTY'
  | 'EMPTY_TABLE'
  | 'LAYOUT_OVERFLOW'
  | 'UNRESOLVED_MARKER'
  | 'COMPLEXITY_LIMIT'
  | 'INVALID_TEMPLATE'
  | 'INVALID_FORMAT'
  | 'INVALID_SCALE';
export interface TemplateIssue {
  kind: TemplateIssueKind;
  location: string;
}

export class DocumentTemplateError extends Error {
  constructor(readonly issues: readonly TemplateIssue[]) {
    super('No se pudo generar el documento oficial');
    this.name = 'DocumentTemplateError';
  }
}
