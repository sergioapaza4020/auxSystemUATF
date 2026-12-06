import { afterEach, describe, expect, it, vi } from 'vitest';

import { getTourSteps, isTourReady, tours } from './tour-registry';
import { preferenceKey, readPreference, recordPreference } from './tour-storage';

afterEach(() => vi.unstubAllGlobals());

describe('report guide', () => {
  const id = 'assistant-reports';
  const target = {} as HTMLElement;

  it('registers the seventh guide only for the report workspace route', () => {
    expect(Object.keys(tours)).toHaveLength(7);
    expect(tours[id].route.test('/dashboard/enrollments/7/reports')).toBe(true);
    expect(tours[id].route.test('/dashboard/enrollments/7')).toBe(false);
    expect(tours[id].route.test('/dashboard/enrollments/7/grades')).toBe(false);
  });

  it('waits for the real editor and preserves optional steps even when the controls are disabled', () => {
    const markers = new Set([
      'assistant-reports-heading',
      'assistant-reports-context',
      'assistant-reports-sections',
      'assistant-reports-fields',
      'assistant-reports-document-status',
      'assistant-reports-save',
      'assistant-reports-docx',
      'assistant-reports-zip',
    ]);

    const findTarget = (marker: string) => (markers.has(marker) ? target : undefined);

    const screen = {
      querySelector: vi.fn().mockReturnValueOnce(target).mockReturnValue(null),
    } as unknown as ParentNode;

    expect(isTourReady(id, screen, findTarget)).toBe(false);
    expect(isTourReady(id, screen, findTarget)).toBe(true);
    expect(getTourSteps(id, findTarget).map(({ element }) => element)).toEqual([
      ...[...markers].map((marker) => `[data-tour="${marker}"]`),
      undefined,
    ]);
    markers.delete('assistant-reports-heading');
    expect(getTourSteps(id, findTarget)).toEqual([]);
  });

  it('persists completion independently of previous guides, other users and later versions', () => {
    const values = new Map<string, string>();

    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => values.get(key), setItem: values.set.bind(values) },
    });
    recordPreference(preferenceKey(8, 'assistant-grades'), true);
    recordPreference(preferenceKey(8, id), true);
    expect(readPreference(preferenceKey(8, id))?.completed).toBe(true);
    expect(readPreference(preferenceKey(8, id, 2))).toBeUndefined();
    expect(readPreference(preferenceKey(9, id))).toBeUndefined();
    expect(readPreference(preferenceKey(8, 'assistant-grades'))?.completed).toBe(true);
    expect(readPreference(preferenceKey(8, 'assistant-attendance'))).toBeUndefined();
  });
});
