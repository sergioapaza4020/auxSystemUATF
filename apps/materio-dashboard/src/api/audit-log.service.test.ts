import { expect, it, vi } from 'vitest';

import { instance } from './config/config';
import { getAuditDetail, getAuditPage } from './audit-log.service';

vi.mock('./config/config', () => ({ instance: { get: vi.fn() } }));

it('uses the existing client and preserves cursor metadata', async () => {
  const page = { data: [], meta: { hasNextPage: true, nextCursor: 'next' } };
  const signal = new AbortController().signal;

  vi.mocked(instance.get).mockResolvedValueOnce({ data: page });
  await expect(getAuditPage({ courseId: '2' }, 'cursor', signal)).resolves.toEqual(page);
  expect(instance.get).toHaveBeenCalledWith('/audit-logs', { params: { courseId: '2', cursor: 'cursor' }, signal });
  vi.mocked(instance.get).mockResolvedValueOnce({ data: { data: { eventId: 'id' } } });
  await expect(getAuditDetail('id', signal)).resolves.toEqual({ eventId: 'id' });
  expect(instance.get).toHaveBeenLastCalledWith('/audit-logs/id', { signal });
});
