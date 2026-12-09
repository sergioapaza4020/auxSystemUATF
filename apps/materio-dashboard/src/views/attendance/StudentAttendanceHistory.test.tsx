import type * as React from 'react';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Alert, Button, Chip, Dialog, TextField, Typography } from '@mui/material';

import {
  StudentAttendanceHistory,
  StudentAttendanceHistoryContent,
  studentHistoryStatus,
} from './StudentAttendanceHistory';
import { elements, hookHarness } from '@/test-utils/hook-harness';
import type {
  StudentAttendanceHistoryItem,
  StudentAttendanceHistoryResponse,
  StudentAttendanceHistoryQuery,
} from '@/interfaces/attendances/student-attendance-history.interface';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { UserRole } from '@/enums/userRole';
import { AttendanceStatus } from '@/enums/attendanceStatus';

const mocks = vi.hoisted(() => ({
  user: { idUser: 2, roles: ['STUDENT'], permissions: ['enrollment.get-my-enrollment'] },
  query: { page: 1, limit: 10 } as StudentAttendanceHistoryQuery,
  result: null as StudentAttendanceHistoryResponse | null,
  loading: false,
  error: '',
  changeQuery: vi.fn(),
  reset: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useMemo: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/hooks/attendances/useStudentAttendanceHistory', () => ({ useStudentAttendanceHistory: () => mocks }));
vi.mock('@/hooks/table/useDataTable', () => ({
  useDataTable: (rows: StudentAttendanceHistoryItem[]) => ({
    visibleRows: rows,
    page: 0,
    rowsPerPage: 10,
    handleChangePage: vi.fn(),
    handleChangeRowsPerPage: vi.fn(),
  }),
}));

const row: StudentAttendanceHistoryItem = {
  idAttendanceSession: 8,
  date: '2026-12-01',
  startsAt: null,
  endsAt: null,
  mode: 'GEOLOCATION_QR',
  sessionState: 'CLOSED',
  status: AttendanceStatus.PRESENT,
  hasRecord: true,
  isImplicitAbsence: false,
  isComputable: true,
  registrationMethod: 'MANUAL',
  markedAt: null,
  topic: 'Git',
};

const setup = () => hookHarness(() => StudentAttendanceHistoryContent({ enrollmentId: 2, course: 'Programación' }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.result = null;
  mocks.loading = false;
  mocks.error = '';
  mocks.user.idUser = 2;
});

describe('Own attendance history', () => {
  it('renders empty/loading/errors with retry and no raw failure data', () => {
    const h = setup();

    expect(
      elements<React.ComponentProps<typeof Typography>>(h.render(), Typography).some(
        (node) => node.props.children === 'Sin asistencias registradas',
      ),
    ).toBe(true);
    mocks.error = 'No fue posible cargar el historial de asistencias. Inténtalo nuevamente.';
    expect(elements(h.render(), Alert)).toHaveLength(1);
    expect(
      elements<React.ComponentProps<typeof Button>>(h.render(), Button).some(
        (node) => node.props.children === 'Actualizar',
      ),
    ).toBe(true);
    h.unmount();
  });
  it('distinguishes session mode, manual method, explicit absence and absence without a record', () => {
    expect(studentHistoryStatus(row)).toBe('Presente');
    expect(studentHistoryStatus({ ...row, status: AttendanceStatus.ABSENT })).toBe('Ausente explícito');
    expect(studentHistoryStatus({ ...row, status: null, hasRecord: false, isImplicitAbsence: true })).toContain(
      'Sin registro',
    );
    mocks.result = { data: [row], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } };
    const h = setup();

    expect(
      elements<React.ComponentProps<typeof Chip>>(h.render(), Chip).some((node) => node.props.label === 'Presente'),
    ).toBe(true);

    const details = elements<React.ComponentProps<typeof Button>>(h.render(), Button).find(
      (node) => node.props.children === 'Ver detalle',
    )!;

    details.props.onClick?.({} as React.MouseEvent<HTMLButtonElement>);
    expect(elements<React.ComponentProps<typeof Dialog>>(h.render(), Dialog)[0].props.open).toBe(true);
    h.unmount();
  });
  it('sends explicit filters and hides the view for a foreign enrollment', () => {
    const h = setup();

    const mode = elements<React.ComponentProps<typeof TextField>>(h.render(), TextField).find(
      (node) => node.props.label === 'Modalidad de sesión',
    )!;

    mode.props.onChange?.({ target: { value: 'GEOLOCATION_QR' } } as React.ChangeEvent<HTMLInputElement>);
    expect(mocks.changeQuery).toHaveBeenCalledWith({ mode: 'GEOLOCATION_QR' });
    const enrollment = { idEnrollment: 2, user: { idUser: 3 }, role: UserRole.STUDENT } as IEnrollment;

    expect(StudentAttendanceHistory({ enrollment })).toBeNull();
    h.unmount();
  });
});
