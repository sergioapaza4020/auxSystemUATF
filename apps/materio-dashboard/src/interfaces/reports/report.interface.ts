export const REPORT_PERMISSION = 'enrollment.get-students-by-enrollment';

export interface ReportContext {
  enrollmentId: number;
  contextKey: string;
  subject: string;
  code: string;
  group: number;
  period: string;
  year: number;
}

export interface ReportSchedule {
  day?: string;
  start?: string;
  end?: string;
  room?: string | null;
}

export interface ReportContactLink {
  id: string;
  name: string;
  url: string;
}

export interface ReportFields {
  careerId?: number | null;
  teacherName?: string | null;
  deliveryDate?: string | null;
  recipient?: string | null;
  recipientTitle?: string | null;
  plannedClasses?: number | null;
  schedules?: ReportSchedule[] | null;
  planningNotes?: string | null;
  communication?: string | null;
  platform?: string | null;
  communicationMedia?: ReportContactLink[];
  learningPlatforms?: ReportContactLink[];
  suspensions?: string | null;
}

export interface ReportClassFields {
  counted?: boolean | null;
}

export interface ReportData {
  fields: ReportFields;
  classes: Partial<Record<number, ReportClassFields>>;
}

export interface ReportDraft {
  id: number;
  version: number;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  data: ReportData;
}

export interface ReportUpdate {
  contextKey: string;
  version: number;
  fields: ReportFields;
  classes: { sessionId: number; changes: ReportClassFields | null }[];
}

export interface ReportSession {
  id: number;
  date: string;
  topic: string | null;
  activity: string | null;
  mode: string;
  state: string | null;
  isComputable: boolean;
  recordCount: number;
  present: number;
  excused: number;
  absent: number;
  pending: number;
}

export interface ReportWorkspace {
  academic: {
    context: ReportContext;
    assistant: { name: string; ci: string; ru: string | null };
    careers: { id: number; name: string; faculty: string }[];
    presentationRecipient?: { name: string; title: string } | null;
    teachers: string[];
    students: { idEnrollment: number; name: string; ru: string | null }[];
    grades: {
      scheme: { details: { name: string; percentage: number }[] } | null;
      students: { idEnrollment: number; totalRaw: number | null }[];
    } | null;
    activities: { idActivity: number; name: string }[];
    sessions: ReportSession[] | null;
    attendanceAverage: null;
  };
  draft: ReportDraft | null;
  form: {
    careerOptions: { id: number; name: string }[];
    careerId: number | null;
    careerName: string | null;
    careerUnavailable: boolean;
    teacherName: string;
    plannedClasses: number;
    days: Record<string, string>;
    slots: Record<string, string>;
    scheduleReview: { schedules: ReportSchedule[]; needsReview: number[]; extraSchedules: number };
    scheduleConflict: boolean;
    legacyLinkReview?: { communication: string | null; platform: string | null };
  };
  missingSessionIds: number[];
  documents: {
    type: 'label' | 'letter' | 'dsa' | 'final';
    ready: boolean;
    checks: { label: string; status: 'complete' | 'optional' | 'missing' | 'unavailable' }[];
  }[];
}
