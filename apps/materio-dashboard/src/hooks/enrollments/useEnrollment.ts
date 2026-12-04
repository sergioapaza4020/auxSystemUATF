'use client';

import { useCallback, useEffect, useState } from 'react';

import { getMyEnrollment } from '@/api/enrollments.service';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

export function useEnrollment(idEnrollment: number) {
  const validId = Number.isSafeInteger(idEnrollment) && idEnrollment > 0;
  const [attempt, setAttempt] = useState(0);

  const [result, setResult] = useState<{
    idEnrollment: number;
    attempt: number;
    enrollment?: IEnrollment;
    error?: string;
  }>();

  const load = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!validId) {
      setResult(undefined);

      return;
    }

    const controller = new AbortController();

    setResult(undefined);
    void getMyEnrollment(idEnrollment, controller.signal).then(
      (enrollment) => {
        if (!controller.signal.aborted) setResult({ idEnrollment, attempt, enrollment });
      },
      (cause) => {
        if (!controller.signal.aborted) setResult({ idEnrollment, attempt, error: getApiErrorMessage(cause) });
      },
    );

    return () => controller.abort();
  }, [idEnrollment, attempt, validId]);

  const current = result?.idEnrollment === idEnrollment && result.attempt === attempt ? result : undefined;

  return {
    enrollment: current?.enrollment ?? null,
    error: validId ? current?.error : 'No se encontró la matriculación.',
    loading: validId && !current,
    load,
  };
}
