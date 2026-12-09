import type {
  StudentAttendanceHistoryQuery,
  StudentAttendanceHistoryResponse,
} from '../../src/interfaces/attendances/student-attendance-history.interface';
import { AttendanceStatus } from '../../src/enums/attendanceStatus';

// Synthetic API only. No connection to any application database, GPS or deployed service.
export async function getMyAttendanceHistory(
  _id: number,
  query: StudentAttendanceHistoryQuery,
): Promise<StudentAttendanceHistoryResponse> {
  await new Promise((done) => setTimeout(done, 100));
  const scenario = new URLSearchParams(window.location.search).get('scenario');
  if (scenario === 'error') throw new Error('Synthetic test failure');
  const rows: StudentAttendanceHistoryResponse['data'] =
    scenario === 'empty'
      ? []
      : [
          {
            idAttendanceSession: 1,
            date: '2026-12-01',
            startsAt: '2026-12-01T14:00:00Z',
            endsAt: '2026-12-01T15:00:00Z',
            mode: 'GEOLOCATION_QR',
            sessionState: 'CLOSED',
            status: AttendanceStatus.PRESENT,
            hasRecord: true,
            isImplicitAbsence: false,
            isComputable: true,
            registrationMethod: 'MANUAL',
            markedAt: '2026-12-01T14:10:00Z',
            topic: 'Control de versiones',
          },
          {
            idAttendanceSession: 2,
            date: '2026-12-02',
            startsAt: null,
            endsAt: null,
            mode: 'MANUAL',
            sessionState: null,
            status: null,
            hasRecord: false,
            isImplicitAbsence: true,
            isComputable: true,
            registrationMethod: null,
            markedAt: null,
            topic: null,
          },
        ];
  const filtered = rows.filter(
    (row) => (!query.mode || row.mode === query.mode) && (!query.method || row.registrationMethod === query.method),
  );
  return {
    data: filtered.slice((query.page - 1) * query.limit, query.page * query.limit),
    meta: {
      page: query.page,
      limit: query.limit,
      total: filtered.length,
      totalPages: Math.ceil(filtered.length / query.limit),
    },
  };
}
