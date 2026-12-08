import { useCallback, useEffect, useRef, useState } from 'react';

import { getEvaluationTypes } from '@/api/assistant-grade-schemes.service';
import { getGradeItems } from '@/api/grade-items.service';

import type { IGradeItem } from '@/interfaces/grade-items/grade-item.interface';
import { useSnackbar } from '../useSnackbar';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

export function useGradeItems(enabled = true, courseId?: number, enrollmentId?: number) {
  const [gradeItems, setGradeItems] = useState<IGradeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState<string>();
  const [error, setError] = useState<string>();
  const sequence = useRef(0);

  const { error: showError } = useSnackbar();

  const scope = `${courseId ?? ''}:${enrollmentId ?? ''}`;

  const load = useCallback(async () => {
    const request = ++sequence.current;

    setRequested(scope);
    setGradeItems([]);
    setLoading(true);
    setError(undefined);

    try {
      const data = courseId ? await getEvaluationTypes(courseId, enrollmentId) : await getGradeItems();

      if (request === sequence.current) setGradeItems(data);
    } catch (cause) {
      if (request !== sequence.current) return;

      const message = getApiErrorMessage(cause);

      setError(message);
      showError(message);
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [courseId, enrollmentId, scope, showError]);

  useEffect(() => {
    if (enabled && requested !== scope) void load();
  }, [enabled, load, requested, scope]);

  return {
    gradeItems: requested === scope ? gradeItems : [],
    loading: loading || requested !== scope,
    error: requested === scope ? error : undefined,
    load,
  };
}
