import type * as React from 'react';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardActionArea } from '@mui/material';

import { getMyEnrollments } from '@/api/enrollments.service';
import { elements, hookHarness } from '@/test-utils/hook-harness';
import { EnrollmentCard } from '@/components/principal/EnrollmentCard';
import { UserRole } from '@/enums/userRole';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';
import type { IMyEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { Principal } from './Principal';

const mocks = vi.hoisted(() => ({
  auth: { user: null as ICurrentUser | null, loading: false },
}));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useMemo: vi.fn(),
  useCallback: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/api/enrollments.service', () => ({ getMyEnrollments: vi.fn() }));

const user: ICurrentUser = {
  idUser: 5,
  idSession: 1,
  name: 'Ana',
  email: 'ana@example.test',
  username: 'ana',
  roles: ['STUDENT'],
  permissions: ['enrollment.get-my-enrollments'],
};

const row = (role: UserRole, idEnrollment: number): IMyEnrollment => ({
  idEnrollment,
  role,
  isActive: true,
  course: { idCourse: 3, code: 'SIS', name: 'Materia', group: 1, isActive: true },
  semester: { idSemester: 20, year: 2026, period: 'II', startDate: '', endDate: '', isActive: true },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth = { user, loading: false };
});

describe('Current subjects', () => {
  it('loads current subject cards for student and assistant without needing user, scheme or activities', async () => {
    vi.mocked(getMyEnrollments).mockResolvedValue([row(UserRole.STUDENT, 10), row(UserRole.ASSISTANT, 11)]);
    const h = hookHarness(Principal);

    h.render();
    await vi.waitFor(() => expect(elements(h.render(), EnrollmentCard)).toHaveLength(2));
    expect(getMyEnrollments).toHaveBeenCalledWith(expect.any(AbortSignal));
    const card = EnrollmentCard({ enrollment: row(UserRole.ASSISTANT, 11) });

    expect(elements<{ href: string }>(card, CardActionArea)[0].props.href).toBe('/dashboard/enrollments/11');
    h.unmount();
  });
  it('keeps an empty current semester empty', async () => {
    vi.mocked(getMyEnrollments).mockResolvedValue([]);
    const h = hookHarness(Principal);

    h.render();
    await Promise.resolve();
    await Promise.resolve();
    expect(elements(h.render(), EnrollmentCard)).toHaveLength(0);
    h.unmount();
  });
  it('aborts the request when leaving the page', () => {
    vi.mocked(getMyEnrollments).mockResolvedValue([]);
    const h = hookHarness(Principal);

    h.render();
    h.unmount();
    expect(vi.mocked(getMyEnrollments).mock.calls[0][0]?.aborted).toBe(true);
  });
});

describe('Authentication and error states', () => {
  const html = (tree: React.ReactNode) => renderToStaticMarkup(tree);

  it('waits for auth and ignores user updates within the same session and permissions', async () => {
    mocks.auth = { user: null, loading: true };
    vi.mocked(getMyEnrollments).mockResolvedValue([]);
    const h = hookHarness(Principal);

    expect(html(h.render())).not.toContain('No tienes materias matriculadas');
    expect(getMyEnrollments).not.toHaveBeenCalled();
    mocks.auth = { user, loading: false };
    h.render();
    await vi.waitFor(() => expect(html(h.render())).toContain('No tienes materias matriculadas'));
    mocks.auth = { ...mocks.auth, user: { ...user, name: 'Updated' } };
    h.render();

    expect(getMyEnrollments).toHaveBeenCalledTimes(1);
    h.unmount();
  });
  it('keeps a failed request distinct from an empty list and offers a retry', async () => {
    vi.mocked(getMyEnrollments).mockRejectedValue(new Error('403 Insufficient permissions'));
    const h = hookHarness(Principal);

    h.render();
    await vi.waitFor(() => expect(html(h.render())).toContain('403 Insufficient permissions'));
    const result = html(h.render());

    expect(result).toContain('403 Insufficient permissions');
    expect(result).not.toContain('No tienes materias matriculadas');

    expect(result).toContain('Reintentar');

    expect(getMyEnrollments).toHaveBeenCalledTimes(1);
    h.unmount();
  });
});
