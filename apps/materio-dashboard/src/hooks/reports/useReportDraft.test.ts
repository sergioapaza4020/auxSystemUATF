import type * as React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getReportWorkspace, saveReportDraft } from '@/api/reports.service';
import type { ReportDraft, ReportWorkspace } from '@/interfaces/reports/report.interface';
import { deferred, hookHarness } from '@/test-utils/hook-harness';

import { reportChanges, reportDraftSaveControl, useReportDraft } from './useReportDraft';

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
  useCallback: vi.fn(),
  useMemo: vi.fn(),
}));
vi.mock('@/api/reports.service', () => ({
  getReportWorkspace: vi.fn(),
  saveReportDraft: vi.fn(),
}));

const initial: ReportWorkspace = {
  academic: {
    context: {
      enrollmentId: 1,
      contextKey: '1:1:1:1:1',
      subject: 'Álgebra',
      code: 'ALG',
      group: 1,
      period: 'I',
      year: 2026,
    },
    assistant: { name: 'Auxiliar', ci: '1', ru: null },
    careers: [],
    teachers: [],
    students: [],
    grades: null,
    sessions: [],
    activities: [],
    attendanceAverage: null,
  },
  draft: null,
  form: {
    careerOptions: [],
    careerId: null,
    careerName: null,
    careerUnavailable: false,
    teacherName: '',
    plannedClasses: 40,
    days: {},
    slots: {},
    scheduleReview: { schedules: [], needsReview: [], extraSchedules: 0 },
    scheduleConflict: false,
  },
  documents: [],
  missingSessionIds: [],
};

const saved: ReportDraft = {
  id: 1,
  version: 1,
  schemaVersion: 1,
  updatedAt: '',
  createdAt: '',
  data: { fields: { planningNotes: 'A' }, classes: {} },
};

describe('report draft patches', () => {
  it.each([
    ['idle', true, false, false, 'Cambios sin guardar.'],
    ['idle', false, false, false, 'El borrador aún no se ha guardado.'],
    ['idle', false, true, true, 'Todos los cambios están guardados.'],
    ['idle', true, true, false, 'Cambios sin guardar.'],
    ['saving', true, true, true, 'Guardando borrador…'],
    ['error', true, true, false, 'Error al guardar. Los cambios siguen aquí; puedes reintentar.'],
    ['conflict', true, true, true, 'Conflicto de versión. Recarga el borrador para continuar.'],
  ] as const)(
    'reflects manual-save state %s without requiring a complete report',
    (status, dirty, hasDraft, disabled, message) => {
      expect(reportDraftSaveControl(status, dirty, hasDraft)).toEqual({ disabled, message });
    },
  );

  it('sends only changed fields and keeps empty strings distinct from explicit removal', () => {
    expect(
      reportChanges(
        {
          fields: { plannedClasses: 4, recipient: 'Dirección', communication: 'Avisos', planningNotes: 'A' },
          classes: {},
        },
        { fields: { plannedClasses: 4, recipient: '', communication: null, planningNotes: 'A' }, classes: {} },
      ),
    ).toEqual({ fields: { recipient: '', communication: null }, classes: [] });
  });

  it('uses stable session IDs for changes, additions and removal', () => {
    expect(
      reportChanges(
        { fields: {}, classes: { 2: { counted: true }, 4: { counted: false } } },
        { fields: {}, classes: { 2: { counted: false }, 9: { counted: true } } },
      ),
    ).toEqual({
      fields: {},
      classes: [
        { sessionId: 2, changes: { counted: false } },
        { sessionId: 4, changes: null },
        { sessionId: 9, changes: { counted: true } },
      ],
    });
  });
});

describe('report draft saving', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('cancels a pending autosave during the guide and retains the draft version until it resumes', async () => {
    const hook = hookHarness(() => useReportDraft({ ...initial, draft: saved }));
    const pending = { fields: { teacherName: 'Docente editado' }, classes: {} };
    const updated: ReportDraft = { ...saved, version: 2, data: pending };

    vi.mocked(saveReportDraft).mockResolvedValue(updated);
    vi.mocked(getReportWorkspace).mockResolvedValue({ ...initial, draft: updated });

    hook.render().setData(pending);
    const edited = hook.render();

    await vi.advanceTimersByTimeAsync(900);
    edited.pauseAutosave(true);

    // Cancel the already scheduled timer even before the state update commits.
    await vi.advanceTimersByTimeAsync(200);
    hook.render();
    await vi.advanceTimersByTimeAsync(5000);
    expect(saveReportDraft).not.toHaveBeenCalled();
    expect(hook.render()).toMatchObject({ dirty: true, draft: saved, data: pending });

    hook.render().pauseAutosave(false);
    hook.render();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveReportDraft).toHaveBeenCalledExactlyOnceWith(1, {
      contextKey: initial.academic.context.contextKey,
      version: 1,
      fields: { teacherName: 'Docente editado' },
      classes: [],
    });
    expect(hook.render()).toMatchObject({ dirty: false, draft: updated, data: pending });
    hook.unmount();
  });

  it('blocks further saves and downloads if the review GET rejects the confirmed context', async () => {
    const next = { ...saved, version: 2, data: { fields: { planningNotes: 'Actualizado' }, classes: {} } };

    vi.mocked(saveReportDraft).mockResolvedValueOnce(next);
    vi.mocked(getReportWorkspace).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { code: 'REPORT_CONTEXT_CHANGED' } },
    });
    const hook = hookHarness(() => useReportDraft({ ...initial, draft: saved }));

    hook.render().setData(next.data);
    await expect(hook.render().save()).resolves.toBe(false);
    expect(hook.render()).toMatchObject({ status: 'conflict', draft: next });
    expect(hook.render().error).toContain('asignación');
    await expect(hook.render().confirmSaved()).resolves.toBeNull();
    hook.unmount();
  });

  it('displays confirmed values on an existing draft while retaining a later edit', async () => {
    const request = deferred<ReportDraft>();

    const updated = {
      ...saved,
      version: 2,
      data: { fields: { planningNotes: 'A', teacherName: 'Docente' }, classes: {} },
    };

    vi.mocked(saveReportDraft).mockReturnValueOnce(request.promise);
    vi.mocked(getReportWorkspace).mockResolvedValueOnce({ ...initial, draft: updated });
    const hook = hookHarness(() => useReportDraft({ ...initial, draft: saved }));

    hook.render().setData({ fields: { planningNotes: 'A', teacherName: ' Docente ' }, classes: {} });
    const saving = hook.render().save();

    hook.render().setData((current) => ({ ...current, fields: { ...current.fields, planningNotes: 'B' } }));
    request.resolve(updated);
    await expect(saving).resolves.toBe(true);
    expect(hook.render().data.fields).toEqual({ planningNotes: 'B', teacherName: 'Docente' });
    expect(hook.render().dirty).toBe(true);

    const next = {
      ...updated,
      version: 3,
      data: { fields: { planningNotes: 'B', teacherName: 'Docente' }, classes: {} },
    };

    vi.mocked(saveReportDraft).mockResolvedValueOnce(next);
    vi.mocked(getReportWorkspace).mockResolvedValueOnce({ ...initial, draft: next });
    await expect(hook.render().save()).resolves.toBe(true);
    expect(saveReportDraft).toHaveBeenLastCalledWith(1, {
      contextKey: initial.academic.context.contextKey,
      version: 2,
      fields: { planningNotes: 'B' },
      classes: [],
    });
    expect(hook.render().dirty).toBe(false);
    hook.unmount();
  });

  it('keeps the edit and displays the validation errors returned for a rejected update', async () => {
    vi.mocked(saveReportDraft).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { message: ['Revisa la fecha.', 'Revisa las clases planificadas.'] } },
    });
    const hook = hookHarness(() => useReportDraft({ ...initial, draft: saved }));

    hook.render().setData({ fields: { plannedClasses: 10001 }, classes: {} });
    await expect(hook.render().save()).resolves.toBe(false);
    expect(hook.render()).toMatchObject({
      dirty: true,
      status: 'error',
      error: 'Revisa la fecha. Revisa las clases planificadas.',
      draft: saved,
    });
    hook.unmount();
  });

  it('debounces and keeps edits made during a save for the next version', async () => {
    const first = deferred<ReportDraft>();
    const second = { ...saved, version: 2, data: { fields: { planningNotes: 'B' }, classes: {} } };

    vi.mocked(saveReportDraft).mockReturnValueOnce(first.promise).mockResolvedValueOnce(second);
    vi.mocked(getReportWorkspace)
      .mockResolvedValueOnce({ ...initial, draft: saved })
      .mockResolvedValueOnce({ ...initial, draft: second });
    const hook = hookHarness(() => useReportDraft(initial));

    hook.render().setData(saved.data);
    hook.render();
    await vi.advanceTimersByTimeAsync(999);
    expect(saveReportDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saveReportDraft).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ version: 0, fields: { planningNotes: 'A' } }),
    );
    hook.render().setData(second.data);
    expect(hook.render().status).toBe('saving');
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveReportDraft).toHaveBeenCalledTimes(1);
    first.resolve(saved);
    await vi.advanceTimersByTimeAsync(0);
    expect(hook.render().dirty).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(saveReportDraft).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ version: 1, fields: { planningNotes: 'B' } }),
    );
    expect(hook.render()).toMatchObject({ dirty: false, status: 'saved' });
    hook.unmount();
  });

  it('preserves local edits on network failure and suspends writing on a conflict', async () => {
    vi.mocked(saveReportDraft)
      .mockRejectedValueOnce(new Error('Offline'))
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 409, data: { code: 'REPORT_DRAFT_VERSION_CONFLICT' } },
      });
    const hook = hookHarness(() => useReportDraft(initial));

    hook.render().setData(saved.data);
    await hook.render().save();
    expect(hook.render()).toMatchObject({ data: saved.data, dirty: true, status: 'error' });
    await hook.render().save();
    expect(hook.render()).toMatchObject({ data: saved.data, dirty: true, status: 'conflict' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(saveReportDraft).toHaveBeenCalledTimes(2);
    await expect(hook.render().confirmSaved()).resolves.toBeNull();
    hook.unmount();
  });

  it('joins an autosave and flushes the latest date and recipient before confirming the download', async () => {
    const first = deferred<ReportDraft>();

    const next = {
      ...saved,
      version: 2,
      data: { fields: { planningNotes: 'A', recipient: 'Dirección', deliveryDate: '2026-11-27' }, classes: {} },
    };

    vi.mocked(saveReportDraft).mockReturnValueOnce(first.promise).mockResolvedValueOnce(next);
    vi.mocked(getReportWorkspace)
      .mockResolvedValueOnce({ ...initial, draft: saved })
      .mockResolvedValueOnce({ ...initial, draft: next });
    const hook = hookHarness(() => useReportDraft(initial));

    hook.render().setData(saved.data);
    const saving = hook.render().save();

    hook.render().setData(next.data);
    const confirmed = hook.render().confirmSaved();

    expect(saveReportDraft).toHaveBeenCalledTimes(1);
    first.resolve(saved);
    await saving;
    await expect(confirmed).resolves.toEqual({ contextKey: initial.academic.context.contextKey, version: 2 });
    expect(saveReportDraft).toHaveBeenLastCalledWith(1, {
      contextKey: initial.academic.context.contextKey,
      version: 1,
      fields: { recipient: 'Dirección', deliveryDate: '2026-11-27' },
      classes: [],
    });
    hook.unmount();
  });
});
