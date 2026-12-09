'use client';

import { useEffect, useState } from 'react';

import { getMyAttendanceHistory } from '@/api/attendances.service';
import type {
  StudentAttendanceHistoryQuery,
  StudentAttendanceHistoryResponse,
} from '@/interfaces/attendances/student-attendance-history.interface';

export const emptyHistoryQuery: StudentAttendanceHistoryQuery = { page: 1, limit: 10 };

export function useStudentAttendanceHistory(idEnrollment: number, revision = 0) {
  const [query, setQuery] = useState<StudentAttendanceHistoryQuery>(emptyHistoryQuery);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<StudentAttendanceHistoryResponse | null>(null);
  const [loaded, setLoaded] = useState('');
  const [error, setError] = useState('');
  const scope = JSON.stringify([idEnrollment, query, retry, revision]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;

    setError('');
    setResult(null);
    setLoaded('');
    void getMyAttendanceHistory(idEnrollment, query, controller.signal)
      .then((data) => {
        if (current) {
          setResult(data);
          setLoaded(scope);
        }
      })
      .catch(() => {
        if (current) {
          setError('No fue posible cargar el historial de asistencias. Inténtalo nuevamente.');
          setLoaded(scope);
        }
      });

    return () => {
      current = false;
      controller.abort();
    };
  }, [idEnrollment, query, retry, revision, scope]);

  const changeQuery = (patch: Partial<StudentAttendanceHistoryQuery>) =>
    setQuery((previous) => ({
      ...previous,
      page: 1,
      ...patch,
    }));

  return {
    query,
    changeQuery,
    reset: () => setQuery(emptyHistoryQuery),
    refresh: () => setRetry((previous) => previous + 1),
    result: loaded === scope ? result : null,
    error: loaded === scope ? error : '',
    loading: loaded !== scope,
  };
}
