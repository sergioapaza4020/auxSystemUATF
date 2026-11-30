import type * as React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { updateAttendanceSessionTopic } from '@/api/attendances.service';
import type { ReportSession } from '@/interfaces/reports/report.interface';
import { hookHarness } from '@/test-utils/hook-harness';

import { reportSessionMetadataChanges, useReportSessionMetadata } from './useReportSessionMetadata';

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
  useMemo: vi.fn(),
  useCallback: vi.fn(),
}));

vi.mock('@/api/attendances.service', () => ({ updateAttendanceSessionTopic: vi.fn() }));

const sessions: ReportSession[] = [
  {
    id: 10,
    date: '2026-08-08',
    topic: 'Tema inicial',
    activity: null,
    mode: 'MANUAL',
    state: 'CLOSED',
    isComputable: true,
    recordCount: 1,
    present: 1,
    excused: 0,
    absent: 0,
    pending: 0,
  },
  {
    id: 20,
    date: '2026-08-08',
    topic: null,
    activity: 'Actividad inicial',
    mode: 'MANUAL',
    state: 'CLOSED',
    isComputable: true,
    recordCount: 1,
    present: 1,
    excused: 0,
    absent: 0,
    pending: 0,
  },
];

describe('report session metadata changes', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('uses session IDs and omits edits reverted to the confirmed value', () => {
    expect(
      reportSessionMetadataChanges({ 10: { topic: 'A', activity: '' } }, { 10: { topic: ' A ', activity: 'nueva' } }),
    ).toEqual([
      {
        sessionId: 10,
        before: { topic: 'A', activity: '' },
        after: { topic: 'A', activity: 'nueva' },
      },
    ]);
    expect(
      reportSessionMetadataChanges({ 10: { topic: 'A', activity: '' } }, { 10: { topic: ' A ', activity: '' } }),
    ).toEqual([]);
  });

  it('saves multiple changed sessions and retains only the failed session for retry', async () => {
    vi.mocked(updateAttendanceSessionTopic)
      .mockResolvedValueOnce({ idAttendanceSession: 10, topic: 'Nuevo tema', activity: null })
      .mockRejectedValueOnce(new Error('Offline'));
    const hook = hookHarness(() => useReportSessionMetadata(sessions));

    hook.render().edit(10, 'topic', 'Nuevo tema');
    hook.render().edit(20, 'activity', 'Nueva actividad');
    expect(hook.render().pending.map(({ sessionId }) => sessionId)).toEqual([10, 20]);
    await expect(hook.render().save()).resolves.toBe(false);

    expect(updateAttendanceSessionTopic).toHaveBeenNthCalledWith(1, 10, 'Nuevo tema', undefined, {
      topic: 'Tema inicial',
      activity: null,
    });
    expect(updateAttendanceSessionTopic).toHaveBeenNthCalledWith(2, 20, undefined, 'Nueva actividad', {
      topic: null,
      activity: 'Actividad inicial',
    });
    expect(hook.render().pending.map(({ sessionId }) => sessionId)).toEqual([20]);
    expect(hook.render().errors[20]).toContain('permanece aquí para reintentar');
    vi.mocked(updateAttendanceSessionTopic).mockResolvedValueOnce({
      idAttendanceSession: 20,
      topic: null,
      activity: 'Nueva actividad',
    });
    await expect(hook.render().save()).resolves.toBe(true);
    expect(updateAttendanceSessionTopic).toHaveBeenCalledTimes(3);
    expect(updateAttendanceSessionTopic).toHaveBeenLastCalledWith(20, undefined, 'Nueva actividad', {
      topic: null,
      activity: 'Actividad inicial',
    });
    expect(hook.render().dirty).toBe(false);
    hook.unmount();
  });

  it('holds a stale session edit on version conflict until the report is reloaded', async () => {
    vi.mocked(updateAttendanceSessionTopic).mockRejectedValue({
      isAxiosError: true,
      response: { status: 409 },
    });
    const hook = hookHarness(() => useReportSessionMetadata(sessions));

    hook.render().edit(10, 'topic', 'Edición local');
    await expect(hook.render().save()).resolves.toBe(false);
    expect(hook.render().conflicts).toEqual([10]);
    expect(hook.render().pending).toHaveLength(1);
    await expect(hook.render().save()).resolves.toBe(false);
    hook.unmount();
  });
});
