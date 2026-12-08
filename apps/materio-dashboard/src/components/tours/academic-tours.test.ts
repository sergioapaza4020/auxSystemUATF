import { afterEach, describe, expect, it, vi } from 'vitest';

import { protectTourScreen } from './protect-tour-screen';
import { getTourSteps, isTourReady, tours } from './tour-registry';
import { preferenceKey, readPreference, recordPreference } from './tour-storage';

afterEach(() => vi.unstubAllGlobals());

describe('academic tours', () => {
  it('registers versioned, independent routes and states', () => {
    expect(tours['assistant-grades'].route.test('/dashboard/enrollments/12/grades')).toBe(true);
    expect(tours['assistant-attendance'].route.test('/dashboard/enrollments/12/attendance')).toBe(true);
    expect(tours['assistant-attendance'].route.test('/dashboard/enrollments/12/attendance/qr')).toBe(false);

    const values = new Map<string, string>();

    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => values.get(key), setItem: values.set.bind(values) },
    });
    recordPreference(preferenceKey(8, 'assistant-grades'), true);
    expect(readPreference(preferenceKey(8, 'assistant-grades'))?.completed).toBe(true);
    expect(readPreference(preferenceKey(9, 'assistant-grades'))).toBeUndefined();
    expect(readPreference(preferenceKey(8, 'assistant-attendance'))).toBeUndefined();
    expect(readPreference(preferenceKey(8, 'assistant-course'))).toBeUndefined();
  });

  it('waits for readiness and excludes unavailable attendance methods', () => {
    const elm = {} as HTMLElement;

    const targets = new Set([
      'assistant-attendance-heading',
      'assistant-attendance-navigation',
      'assistant-attendance-history',
    ]);

    const find = (name: string) => (targets.has(name) ? elm : undefined);
    const querySelector = vi.fn().mockReturnValueOnce(elm).mockReturnValue(null);
    const root = { querySelector } as unknown as ParentNode;

    expect(isTourReady('assistant-attendance', root, find)).toBe(false);
    expect(isTourReady('assistant-attendance', root, find)).toBe(true);
    expect(getTourSteps('assistant-attendance', find).map((step) => step.element)).toEqual([
      '[data-tour="assistant-attendance-heading"]',
      '[data-tour="assistant-attendance-navigation"]',
      '[data-tour="assistant-attendance-history"]',
      undefined,
    ]);
  });

  it('uses the actual visible editable cell and avoids inventing a save action', () => {
    const cell = {} as HTMLElement;

    expect(
      getTourSteps('assistant-grades', (name) =>
        ['assistant-grades-heading', 'assistant-grades-input'].includes(name) ? cell : undefined,
      ).map(({ element }) => element),
    ).toEqual(['[data-tour="assistant-grades-heading"]', cell, undefined]);
  });
});

describe('academic interaction protection', () => {
  it('blocks academic events in capture, preserves other controls and releases on abort', () => {
    class TestNode {}
    const target = new TestNode();
    const outside = new TestNode();
    const screen = { contains: (node: TestNode) => node === target } as unknown as HTMLElement;
    const events = new EventTarget();

    vi.stubGlobal('Node', TestNode);
    vi.stubGlobal('window', events);
    const guard = protectTourScreen(screen);

    function dispatch(type: string, node: TestNode) {
      const event = new Event(type, { cancelable: true });

      Object.defineProperty(event, 'target', { value: node });

      return events.dispatchEvent(event);
    }

    for (const type of ['click', 'keydown', 'beforeinput', 'input', 'change', 'submit', 'drop']) {
      expect(dispatch(type, target)).toBe(false);
      expect(dispatch(type, outside)).toBe(true);
    }

    expect(dispatch('wheel', target)).toBe(true);
    guard.abort();
    expect(dispatch('click', target)).toBe(true);
    expect(dispatch('submit', target)).toBe(true);
  });
});
