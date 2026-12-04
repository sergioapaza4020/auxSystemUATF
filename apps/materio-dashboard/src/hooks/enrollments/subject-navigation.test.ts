import type * as React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { getMyEnrollment, getMyEnrollments } from '@/api/enrollments.service';
import { UserRole } from '@/enums/userRole';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { deferred, hookHarness } from '@/test-utils/hook-harness';

import { useEnrollment } from './useEnrollment';
import { useMyEnrollments } from './useMyEnrollments';

const auth = vi.hoisted(() => ({ user: null as ICurrentUser | null, loading: false }));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useCallback: vi.fn(),
  useRef: vi.fn(),
  useMemo: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/api/enrollments.service', () => ({ getMyEnrollment: vi.fn(), getMyEnrollments: vi.fn() }));

const user = (idSession: number): ICurrentUser => ({
  idUser: 1,
  idSession,
  name: 'Ana',
  username: 'ana',
  email: 'ana@example.test',
  roles: ['STUDENT'],
  permissions: ['enrollment.get-my-enrollments'],
});

const enrollment = (idEnrollment: number) => ({ idEnrollment, role: UserRole.STUDENT, isActive: true }) as IEnrollment;

const cleanups: Array<() => void> = [];

function mount<T>(useHook: () => T) {
  const hook = hookHarness(useHook);

  cleanups.push(hook.unmount);

  return hook;
}

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.resetAllMocks();
});

describe('subject navigation requests', () => {
  it('shares one pending list between home and menu and reloads for a new session', async () => {
    auth.user = user(1);
    const first = deferred<IEnrollment[]>();
    const second = deferred<IEnrollment[]>();

    vi.mocked(getMyEnrollments).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const menu = mount(useMyEnrollments);
    const home = mount(useMyEnrollments);

    expect(menu.render().loading).toBe(true);
    expect(home.render().loading).toBe(true);
    expect(getMyEnrollments).toHaveBeenCalledTimes(1);

    first.resolve([enrollment(1)]);
    await vi.waitFor(() => expect(home.render().enrollments[0]?.idEnrollment).toBe(1));
    expect(menu.render().enrollments[0]?.idEnrollment).toBe(1);

    auth.user = user(2);
    expect(menu.render()).toMatchObject({ loading: true, enrollments: [] });
    expect(home.render()).toMatchObject({ loading: true, enrollments: [] });
    expect(getMyEnrollments).toHaveBeenCalledTimes(2);

    auth.user = { ...user(2), permissions: [] };
    expect(home.render()).toMatchObject({ loading: false, canRead: false, enrollments: [] });
    expect(menu.render()).toMatchObject({ loading: false, canRead: false, enrollments: [] });
    expect(vi.mocked(getMyEnrollments).mock.calls[1][0]?.aborted).toBe(true);
  });

  it('ignores a late response after switching subjects and lets HTTP errors be retried', async () => {
    let id = 1;
    const slow = deferred<IEnrollment>();

    vi.mocked(getMyEnrollment)
      .mockReturnValueOnce(slow.promise)
      .mockRejectedValueOnce(new Error('Error HTTP simulado'))
      .mockResolvedValueOnce(enrollment(2));

    const detail = mount(() => useEnrollment(id));

    expect(detail.render().loading).toBe(true);
    id = 2;
    expect(detail.render()).toMatchObject({ loading: true, enrollment: null });
    expect(vi.mocked(getMyEnrollment).mock.calls[0][1]?.aborted).toBe(true);
    await vi.waitFor(() => expect(detail.render().error).toBe('Error HTTP simulado'));

    detail.render().load();
    expect(detail.render()).toMatchObject({ loading: true, error: undefined });
    await vi.waitFor(() => expect(detail.render().enrollment?.idEnrollment).toBe(2));

    slow.resolve(enrollment(1));
    await slow.promise;
    expect(detail.render().enrollment?.idEnrollment).toBe(2);
  });
});
