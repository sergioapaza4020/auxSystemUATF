import type { PaginationMeta } from '@/interfaces/apiResponse';
import type { AttendanceStatus } from '@/enums/attendanceStatus';
import type {
  AttendanceSessionMode,
  AttendanceRegistrationMethod,
  AttendanceSessionState,
} from './attendance.interface';

export interface StudentAttendanceHistoryItem {
  idAttendanceSession: number;
  date: string;
  startsAt: string | null;
  endsAt: string | null;
  mode: AttendanceSessionMode;
  sessionState: AttendanceSessionState | null;
  status: AttendanceStatus | null;
  hasRecord: boolean;
  isImplicitAbsence: boolean;
  isComputable: boolean;
  registrationMethod: AttendanceRegistrationMethod | null;
  markedAt: string | null;
  topic: string | null;
}
export interface StudentAttendanceHistoryQuery {
  page: number;
  limit: number;
  from?: string;
  to?: string;
  status?: AttendanceStatus;
  mode?: AttendanceSessionMode;
  method?: AttendanceRegistrationMethod;
}
export interface StudentAttendanceHistoryResponse {
  data: StudentAttendanceHistoryItem[];
  meta: PaginationMeta;
}
