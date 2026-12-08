'use client';

import { useCallback, useEffect, useState } from 'react';

import { getRoles } from '@/api/roles.service';

import type { IRole } from '@/interfaces/roles/role.interface';

export function useRoles() {
  const [roles, setRoles] = useState<IRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const data = await getRoles();

      setRoles(data);
    } catch (cause) {
      setError(true);
      throw cause;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load().catch(() => {});
  }, [load]);

  return {
    roles,
    loading,
    error,
    load,
  };
}
