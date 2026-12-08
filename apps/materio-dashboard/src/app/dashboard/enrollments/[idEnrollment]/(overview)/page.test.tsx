import type * as React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getGradesByEnrollment } from '@/api/grades.service';
import { UserRole } from '@/enums/userRole';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { hookHarness } from '@/test-utils/hook-harness';

import EnrollmentDetailPage from './page';

const fixture = vi.hoisted(() => ({
  enrollment: null as IEnrollment | null,
  user: null as ICurrentUser | null,
  id: '7',
  loading: true,
}));

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useMemo: vi.fn(),
  useCallback: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useParams: () => ({ idEnrollment: fixture.id }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: fixture.user, loading: false }) }));
vi.mock('@/hooks/enrollments/useEnrollment', () => ({
  useEnrollment: () => ({ enrollment: fixture.enrollment, loading: fixture.loading }),
}));
vi.mock('@/hooks/assistant-grade-schemes/useAssistantGradeScheme', () => ({
  useAssistantGradeScheme: () => ({ scheme: null, loading: false, saving: false }),
}));
vi.mock('@/views/admin/enrollments/EnrollmentDetail', () => ({ EnrollmentDetail: () => null }));
vi.mock('@/api/grades.service', () => ({ getGradesByEnrollment: vi.fn() }));

function detail() {
  const page = EnrollmentDetailPage();

  return (page.type as (props: typeof page.props) => React.ReactElement)(page.props);
}

function subject(role: UserRole, hasScheme = true): IEnrollment {
  return {
    idEnrollment: 7,
    role,
    course: { idCourse: 9, gradeScheme: hasScheme ? { idGradeScheme: 1 } : null },
  } as IEnrollment;
}

const cleanups: (() => void)[] = [];

function mountDetail() {
  const hook = hookHarness(detail);

  cleanups.push(hook.unmount);

  return hook;
}

beforeEach(() => {
  fixture.user = {
    idUser: 1,
    idSession: 3,
    roles: ['ASSISTANT', 'STUDENT'],
    permissions: ['enrollment.get-my-enrollment', 'grade.get-by-enrollment'],
    username: 'persona',
    name: 'Persona',
    email: 'persona@example.test',
  };
  fixture.id = '7';
  fixture.enrollment = null;
  fixture.loading = true;
  vi.mocked(getGradesByEnrollment).mockResolvedValue([]);
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.clearAllMocks();
});

describe('grades on the subject overview', () => {
  it('does not request the assistant’s own grades even when the user has both roles and grade permissions', () => {
    const detail = mountDetail();

    detail.render();
    expect(getGradesByEnrollment).not.toHaveBeenCalled();

    fixture.enrollment = subject(UserRole.ASSISTANT);
    fixture.loading = false;
    detail.render();

    expect(getGradesByEnrollment).not.toHaveBeenCalled();
  });

  it('loads authorised student grades for the confirmed enrollment and aborts when leaving', () => {
    const detail = mountDetail();

    detail.render();
    expect(getGradesByEnrollment).not.toHaveBeenCalled();

    fixture.enrollment = subject(UserRole.STUDENT);
    fixture.loading = false;
    expect(detail.render().props.loadingGrades).toBe(true);
    expect(getGradesByEnrollment).toHaveBeenCalledExactlyOnceWith(7, expect.any(AbortSignal));

    detail.unmount();
    expect(vi.mocked(getGradesByEnrollment).mock.calls[0][1]?.aborted).toBe(true);
  });

  it('loads auxiliary grades without a general scheme and still requires the grade permission', () => {
    fixture.enrollment = subject(UserRole.STUDENT, false);
    fixture.loading = false;
    const detail = mountDetail();

    expect(detail.render().props.loadingGrades).toBe(true);
    expect(getGradesByEnrollment).toHaveBeenCalledExactlyOnceWith(7, expect.any(AbortSignal));
    vi.mocked(getGradesByEnrollment).mockClear();
    fixture.user!.permissions = ['enrollment.get-my-enrollment'];
    fixture.enrollment = subject(UserRole.STUDENT);

    expect(detail.render().props.gradesFeedback.props.children).toContain('No tienes permiso');
    expect(getGradesByEnrollment).not.toHaveBeenCalled();
  });

  it('changes the detail key when route, permissions or session change', () => {
    const initial = EnrollmentDetailPage().key;

    fixture.id = '8';
    const route = EnrollmentDetailPage().key;

    expect(route).not.toBe(initial);

    fixture.user!.permissions = ['enrollment.get-my-enrollment'];
    const permissions = EnrollmentDetailPage().key;

    expect(permissions).not.toBe(route);

    fixture.user!.idSession = 4;
    expect(EnrollmentDetailPage().key).not.toBe(permissions);
  });
});
