import { describe, expect, it, vi } from 'vitest';

import { selectContextualTour } from './TourContext';
import type { ContextualTour } from './TourContext';
import { tours } from './tour-registry';
import type { TourId } from './tour-registry';

const overview = '/dashboard/enrollments/12';
const user = { idUser: 1, idSession: 2 };

const routes = {
  home: '/dashboard',
  'admin-bulk-import': '/dashboard/super-admin/users/import',
  'admin-roles-permissions': '/dashboard/super-admin/roles',
  'student-course': overview,
  'assistant-course': overview,
  'assistant-course-configuration': overview,
  'assistant-grades': overview + '/grades',
  'assistant-attendance': overview + '/attendance',
  'assistant-reports': overview + '/reports',
} satisfies Record<TourId, string>;

function ready(id: TourId, dialog: HTMLElement | null = null): ContextualTour {
  return {
    id,
    pathname: routes[id],
    userId: user.idUser,
    sessionId: user.idSession,
    dialog,
    loading: false,
    running: false,
    start: vi.fn(),
  };
}

describe('contextual help', () => {
  it.each(Object.entries(routes) as [TourId, string][])('starts the available guide %s', (id, pathname) => {
    const entry = ready(id);

    expect(tours[id].route.test(pathname)).toBe(true);
    selectContextualTour([entry], pathname, user)?.start();
    expect(entry.start).toHaveBeenCalledOnce();
  });

  it('uses the academic view registered on the shared route', () => {
    const dualRole = { ...user, roles: ['ASSISTANT', 'STUDENT'] };

    expect(selectContextualTour([ready('student-course')], overview, dualRole)?.id).toBe('student-course');
    expect(selectContextualTour([ready('assistant-course')], overview, dualRole)?.id).toBe('assistant-course');
  });

  it('prefers a ready configuration dialog and restores help for the course when it closes', () => {
    const course = ready('assistant-course');
    const dialog = ready('assistant-course-configuration', {} as HTMLElement);

    expect(selectContextualTour([dialog, course], overview, user)).toBe(dialog);
    expect(selectContextualTour([course], overview, user)).toBe(course);
  });

  it('hides help without a ready view or when route, enrollment or authentication change', () => {
    const entry = ready('assistant-grades');

    for (const path of ['/dashboard/account-settings', '/dashboard/enrollments/13/grades', null]) {
      expect(selectContextualTour([entry], path, user)).toBeUndefined();
    }

    expect(selectContextualTour([], entry.pathname, user)).toBeUndefined();
    expect(selectContextualTour([entry], entry.pathname, null)).toBeUndefined();
    expect(selectContextualTour([entry], entry.pathname, { ...user, idUser: 3 })).toBeUndefined();
    expect(selectContextualTour([entry], entry.pathname, { ...user, idSession: 3 })).toBeUndefined();
  });
});
