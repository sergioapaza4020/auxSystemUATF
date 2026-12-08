import { useCallback, useEffect, useRef, useState } from 'react';
import type { SetStateAction } from 'react';

import { isAxiosError } from 'axios';

import { getReportWorkspace, saveReportDraft } from '@/api/reports.service';
import type { ReportData, ReportDraft, ReportUpdate, ReportWorkspace } from '@/interfaces/reports/report.interface';

function diffFields<T extends object>(before: T, after: T): T {
  const changes = {} as T;

  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes[key] = after[key];
  }

  return changes;
}

export function reportChanges(before: ReportData, after: ReportData): Pick<ReportUpdate, 'fields' | 'classes'> {
  const classes: ReportUpdate['classes'] = [];

  for (const id of new Set([...Object.keys(before.classes), ...Object.keys(after.classes)].map(Number))) {
    const current = after.classes[id];

    if (!current) {
      if (before.classes[id]) classes.push({ sessionId: id, changes: null });
      continue;
    }

    const changes = diffFields(before.classes[id] ?? {}, current);

    if (Object.keys(changes).length) classes.push({ sessionId: id, changes });
  }

  return { fields: diffFields(before.fields, after.fields), classes };
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

export function reportDraftSaveControl(status: SaveState, dirty: boolean, hasDraft: boolean) {
  if (status === 'saving') return { disabled: true, message: 'Guardando borrador…' };
  if (status === 'conflict')
    return { disabled: true, message: 'Conflicto de versión. Recarga el borrador para continuar.' };

  if (status === 'error' && dirty)
    return {
      disabled: false,
      message: 'Error al guardar. Los cambios siguen aquí; puedes reintentar.',
    };
  if (dirty) return { disabled: false, message: 'Cambios sin guardar.' };
  if (hasDraft) return { disabled: true, message: 'Todos los cambios están guardados.' };

  return { disabled: false, message: 'El borrador aún no se ha guardado.' };
}

export function useReportDraft(initial: ReportWorkspace) {
  const blank: ReportData = { fields: {}, classes: {} };
  const [workspace, setWorkspace] = useState(initial);
  const [draft, setDraft] = useState<ReportDraft | null>(initial.draft);
  const [data, setLocalData] = useState<ReportData>(initial.draft?.data ?? blank);
  const latest = useRef(data);
  const baseline = useRef(data);
  const revision = useRef(initial.draft?.version ?? 0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const conflict = useRef(false);
  const reviewRequest = useRef(0);
  const [status, setStatus] = useState<SaveState>('idle');
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState(false);
  const [externalDirty, setExternalDirty] = useState(false);
  const [autosavePaused, setAutosavePaused] = useState(false);
  const autosaveTimer = useRef<number>();

  const pauseAutosave = useCallback((paused: boolean) => {
    if (paused) window.clearTimeout(autosaveTimer.current);
    setAutosavePaused(paused);
  }, []);

  const changes = reportChanges(baseline.current, data);
  const dirty = !!(Object.keys(changes.fields).length || changes.classes.length);
  const { enrollmentId, contextKey } = workspace.academic.context;

  function setData(update: SetStateAction<ReportData>) {
    latest.current = typeof update === 'function' ? update(latest.current) : update;
    setLocalData(latest.current);
    setStatus((current) => (current === 'error' ? 'idle' : current));
  }

  function markConflict(message: string) {
    conflict.current = true;
    setStatus('conflict');
    setError(message);
    setRefreshError(false);
  }

  async function refresh(saved: ReportDraft) {
    const request = ++reviewRequest.current;

    try {
      const fresh = await getReportWorkspace(enrollmentId);

      if (request !== reviewRequest.current) return;

      if (fresh.academic.context.contextKey !== contextKey || fresh.draft?.version !== saved.version) {
        markConflict('El contexto o el borrador cambió. Recarga el informe antes de continuar.');

        return;
      }

      setWorkspace(fresh);
      setRefreshError(false);
    } catch (failure) {
      if (request !== reviewRequest.current) return;

      if (isAxiosError<{ code?: string }>(failure) && failure.response?.status === 409) {
        markConflict('La asignación o el borrador cambió al actualizar la revisión. Recarga el informe.');
      } else {
        setRefreshError(true);
      }
    }
  }

  function save(): Promise<boolean> {
    if (inFlight.current) return inFlight.current;
    if (conflict.current) return Promise.resolve(false);
    const snapshot = latest.current;
    const updates = reportChanges(baseline.current, snapshot);

    if (revision.current && !Object.keys(updates.fields).length && !updates.classes.length)
      return Promise.resolve(true);

    const request = persist().finally(() => {
      inFlight.current = null;
    });

    inFlight.current = request;

    return request;

    async function persist() {
      reviewRequest.current++;
      setStatus('saving');
      setError('');

      try {
        const saved = await saveReportDraft(enrollmentId, { ...updates, contextKey, version: revision.current });

        // Reapply only edits made after the snapshot over the server's confirmed data.
        const pending = reportChanges(snapshot, latest.current);
        const classes = { ...saved.data.classes };

        for (const { sessionId, changes } of pending.classes) {
          if (changes === null) delete classes[sessionId];
          else classes[sessionId] = { ...classes[sessionId], ...changes };
        }

        baseline.current = saved.data;
        latest.current = { fields: { ...saved.data.fields, ...pending.fields }, classes };
        setLocalData(latest.current);
        revision.current = saved.version;
        setDraft(saved);
        await refresh(saved);
        setStatus((current) => (current === 'conflict' ? current : 'saved'));

        return !conflict.current;
      } catch (failure) {
        const response = isAxiosError<{ code?: string; message?: string | string[] }>(failure)
          ? failure.response
          : undefined;

        const message = response?.data?.message;

        if (response?.status === 409) {
          markConflict(
            response.data?.code === 'REPORT_SESSION_UNAVAILABLE'
              ? 'Una sesión dejó de estar disponible. Recarga el informe para revisar los cambios.'
              : 'El contexto o el borrador cambió. Recarga el informe antes de continuar.',
          );
        } else {
          setStatus('error');
          const validation = Array.isArray(message) ? message.join(' ') : message;

          setError(
            response?.status === 400 && validation
              ? validation
              : 'No se pudo guardar el borrador. Los cambios siguen en esta página. Intenta de nuevo.',
          );
        }

        return false;
      }
    }
  }

  async function confirmSaved() {
    if (inFlight.current && !(await inFlight.current)) return null;

    while (!conflict.current) {
      const pending = reportChanges(baseline.current, latest.current);

      if (!Object.keys(pending.fields).length && !pending.classes.length) {
        return { contextKey, version: revision.current };
      }

      if (!(await save())) return null;
    }

    return null;
  }

  useEffect(() => {
    if (autosavePaused || !dirty || status === 'saving' || status === 'conflict' || status === 'error') return;
    const timer = window.setTimeout(() => void save(), 1000);

    autosaveTimer.current = timer;

    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    if (!dirty && !externalDirty && status !== 'saving') return;

    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    const linkNavigation = (event: MouseEvent) => {
      if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;

      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const destination = new URL(link.href, window.location.href);

      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search &&
        destination.origin === window.location.origin
      )
        return;
      if (window.confirm('Hay cambios sin guardar. ¿Quieres salir del informe?')) return;
      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener('beforeunload', leave);
    document.addEventListener('click', linkNavigation, true);

    return () => {
      window.removeEventListener('beforeunload', leave);
      document.removeEventListener('click', linkNavigation, true);
    };
  }, [dirty, externalDirty, status]);

  return {
    workspace,
    draft,
    data,
    setData,
    dirty,
    status,
    error,
    refreshError,
    save,
    refresh,
    confirmSaved,
    setExternalDirty,
    pauseAutosave,
  };
}
