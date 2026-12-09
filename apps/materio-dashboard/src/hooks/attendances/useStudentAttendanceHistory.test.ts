import type * as React from 'react';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hookHarness, deferred } from '@/test-utils/hook-harness';
import { useStudentAttendanceHistory } from './useStudentAttendanceHistory';
import type { StudentAttendanceHistoryResponse } from '@/interfaces/attendances/student-attendance-history.interface';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
  useMemo: vi.fn(),
}));
vi.mock('@/api/attendances.service', () => ({ getMyAttendanceHistory: mocks.get }));
const empty: StudentAttendanceHistoryResponse = { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } };

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue(empty);
});

describe('Student history query lifecycle', () => {
  it('loads, resets pagination for filters and retries sanitized errors', async () => {
    const h = hookHarness(() => useStudentAttendanceHistory(2));

    expect(h.render().loading).toBe(true);
    await flush();
    expect(h.render().result).toEqual(empty);
    h.render().changeQuery({ page: 3 });
    h.render();
    await flush();
    expect(mocks.get).toHaveBeenLastCalledWith(2, { page: 3, limit: 10 }, expect.any(AbortSignal));
    h.render().changeQuery({ mode: 'GEOLOCATION_QR' });
    mocks.get.mockRejectedValueOnce(new Error('SQL private details'));
    h.render();
    await flush();
    expect(h.render().query.page).toBe(1);
    expect(h.render().error).toContain('No fue posible cargar');
    expect(h.render().error).not.toContain('SQL');
    h.render().refresh();
    h.render();
    await flush();
    expect(h.render().error).toBe('');
    h.render().reset();
    h.render();
    await flush();
    expect(h.render().query).toEqual({ page: 1, limit: 10 });
    h.unmount();
  });
  it('cancels stale requests and never mixes enrollment responses', async () => {
    const pending = deferred<StudentAttendanceHistoryResponse>();
    let id = 2;

    mocks.get.mockReturnValueOnce(pending.promise);
    const h = hookHarness(() => useStudentAttendanceHistory(id));

    h.render();
    const signal = mocks.get.mock.calls[0][2] as AbortSignal;

    id = 3;
    h.render();
    await flush();
    expect(signal.aborted).toBe(true);
    pending.resolve({ ...empty, meta: { ...empty.meta, total: 99 } });
    await flush();
    expect(h.render().result?.meta.total).toBe(0);
    h.unmount();
  });
});
