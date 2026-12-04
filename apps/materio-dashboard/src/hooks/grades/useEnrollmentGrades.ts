import { useCallback, useEffect, useRef, useState } from 'react';

import { getGradesByEnrollment } from '@/api/grades.service';
import type { IGrade } from '@/interfaces/grades/grade.interface';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

export function useEnrollmentGrades(idEnrollment: number | null) {
  const [grades, setGrades] = useState<IGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request = useRef<AbortController>();

  const load = useCallback(async () => {
    if (idEnrollment === null) return;

    request.current?.abort();
    const controller = new AbortController();

    request.current = controller;
    setLoading(true);
    setError(null);

    try {
      const data = await getGradesByEnrollment(idEnrollment, controller.signal);

      if (!controller.signal.aborted) setGrades(data);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setGrades([]);
        setError(getApiErrorMessage(reason));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [idEnrollment]);

  useEffect(() => {
    void load();

    return () => request.current?.abort();
  }, [load]);

  return {
    grades: idEnrollment === null ? [] : grades,
    loading: idEnrollment !== null && loading,
    error: idEnrollment === null ? null : error,
    load,
  };
}
