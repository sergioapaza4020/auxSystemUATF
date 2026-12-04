import { useCallback, useEffect, useState } from 'react';

import { getGradeItems } from '@/api/grade-items.service';

import type { IGradeItem } from '@/interfaces/grade-items/grade-item.interface';
import { useSnackbar } from '../useSnackbar';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

export function useGradeItems(enabled = true) {
  const [gradeItems, setGradeItems] = useState<IGradeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string>();

  const { error: showError } = useSnackbar();

  const load = useCallback(async () => {
    setRequested(true);
    setLoading(true);
    setError(undefined);

    try {
      const data = await getGradeItems();

      setGradeItems(data);
    } catch (cause) {
      const message = getApiErrorMessage(cause);

      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    if (enabled && !requested) void load();
  }, [enabled, load, requested]);

  return {
    gradeItems,
    loading,
    error,
    load,
  };
}
