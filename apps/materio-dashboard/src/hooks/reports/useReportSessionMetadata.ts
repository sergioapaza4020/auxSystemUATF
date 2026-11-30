import { useEffect, useRef, useState } from 'react';

import { isAxiosError } from 'axios';

import { updateAttendanceSessionTopic } from '@/api/attendances.service';
import type { ReportSession } from '@/interfaces/reports/report.interface';

export interface SessionMetadata {
  topic: string;
  activity: string;
}

export interface PendingSessionMetadata {
  sessionId: number;
  before: SessionMetadata;
  after: SessionMetadata;
}

function normalized(value: string | null | undefined) {
  return value?.trim() ?? '';
}

function sessionValues(sessions: ReportSession[] | null): Record<number, SessionMetadata> {
  return Object.fromEntries(
    (sessions ?? []).map((session) => [
      session.id,
      { topic: normalized(session.topic), activity: normalized(session.activity) },
    ]),
  );
}

export function reportSessionMetadataChanges(
  confirmed: Record<number, SessionMetadata>,
  values: Record<number, SessionMetadata>,
): PendingSessionMetadata[] {
  return Object.keys(values)
    .map(Number)
    .sort((left, right) => left - right)
    .flatMap((sessionId) => {
      const before = confirmed[sessionId];
      const after = values[sessionId];

      if (!before || (before.topic === normalized(after.topic) && before.activity === normalized(after.activity)))
        return [];

      return [{ sessionId, before, after: { topic: normalized(after.topic), activity: normalized(after.activity) } }];
    });
}

export function useReportSessionMetadata(sessions: ReportSession[] | null) {
  const initial = sessionValues(sessions);
  const [values, setLocalValues] = useState(initial);
  const valuesRef = useRef(values);
  const [confirmed, setConfirmed] = useState(initial);
  const confirmedRef = useRef(confirmed);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [conflicts, setConflicts] = useState<number[]>([]);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const pending = reportSessionMetadataChanges(confirmed, values);

  useEffect(() => {
    if (sessions === null) return;
    const serverValues = sessionValues(sessions);
    const nextConfirmed = { ...serverValues };
    const nextValues = { ...valuesRef.current };

    for (const [rawId, oldConfirmed] of Object.entries(confirmedRef.current)) {
      const id = Number(rawId);
      const oldValue = valuesRef.current[id];

      if (
        !serverValues[id] &&
        oldValue &&
        (oldValue.topic !== oldConfirmed.topic || oldValue.activity !== oldConfirmed.activity)
      )
        nextConfirmed[id] = oldConfirmed;
      else if (!serverValues[id]) delete nextValues[id];
    }

    for (const [rawId, serverValue] of Object.entries(serverValues)) {
      const id = Number(rawId);
      const oldConfirmed = confirmedRef.current[id];
      const oldValue = valuesRef.current[id];

      if (
        !oldConfirmed ||
        !oldValue ||
        (oldValue.topic === oldConfirmed.topic && oldValue.activity === oldConfirmed.activity)
      )
        nextValues[id] = serverValue;
    }

    confirmedRef.current = nextConfirmed;
    valuesRef.current = nextValues;
    setConfirmed(nextConfirmed);
    setLocalValues(nextValues);
  }, [sessions]);

  function edit(sessionId: number, field: keyof SessionMetadata, value: string) {
    const next = { ...valuesRef.current, [sessionId]: { ...valuesRef.current[sessionId], [field]: value } };

    valuesRef.current = next;
    setLocalValues(next);
    setErrors((current) => {
      if (!current[sessionId] || conflicts.includes(sessionId)) return current;
      const result = { ...current };

      delete result[sessionId];

      return result;
    });
  }

  function save(): Promise<boolean> {
    if (inFlight.current) return inFlight.current;
    if (conflicts.length) return Promise.resolve(false);
    const snapshot = reportSessionMetadataChanges(confirmedRef.current, valuesRef.current);

    if (!snapshot.length) return Promise.resolve(true);
    if (snapshot.some(({ after }) => [...after.topic].length > 255 || [...after.activity].length > 255))
      return Promise.resolve(false);

    setSaving(true);

    const request = Promise.all(
      snapshot.map(async ({ sessionId, before, after }) => {
        try {
          const response = await updateAttendanceSessionTopic(
            sessionId,
            after.topic !== before.topic ? after.topic || null : undefined,
            after.activity !== before.activity ? after.activity || null : undefined,
            { topic: before.topic || null, activity: before.activity || null },
          );

          const saved = { topic: normalized(response.topic), activity: normalized(response.activity) };

          confirmedRef.current = { ...confirmedRef.current, [sessionId]: saved };
          setConfirmed(confirmedRef.current);
          const current = valuesRef.current[sessionId];

          if (current?.topic.trim() === after.topic && current.activity.trim() === after.activity) {
            valuesRef.current = { ...valuesRef.current, [sessionId]: saved };
            setLocalValues(valuesRef.current);
          }

          setErrors((existing) => {
            const next = { ...existing };

            delete next[sessionId];

            return next;
          });
          setConflicts((existing) => existing.filter((id) => id !== sessionId));

          return { sessionId, ok: true as const };
        } catch (failure) {
          const isConflict = isAxiosError(failure) && failure.response?.status === 409;

          const message = isConflict
            ? 'La sesión cambió en otra pestaña. Recarga el informe para revisar la versión actual.'
            : 'No se guardó esta sesión. El cambio permanece aquí para reintentar.';

          setErrors((existing) => ({ ...existing, [sessionId]: message }));
          if (isConflict)
            setConflicts((existing) => (existing.includes(sessionId) ? existing : [...existing, sessionId]));

          return { sessionId, ok: false as const };
        }
      }),
    )
      .then(
        (results) =>
          results.every(({ ok }) => ok) &&
          reportSessionMetadataChanges(confirmedRef.current, valuesRef.current).length === 0,
      )
      .finally(() => {
        inFlight.current = null;
        setSaving(false);
      });

    inFlight.current = request;

    return request;
  }

  return {
    values,
    pending,
    dirty: pending.length > 0,
    saving,
    errors,
    conflicts,
    edit,
    save,
  };
}
