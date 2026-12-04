'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  IAssistantGradeScheme,
  IAssistantGradeSchemeCreate,
} from '@/interfaces/grade-schemes/assistant-grade-scheme.interface';

import {
  createAssistantGradeScheme,
  getMyAssistantGradeScheme,
  updateAssistantGradeScheme,
  deleteAssistantGradeScheme,
  reactivateAssistantGradeScheme,
} from '@/api/assistant-grade-schemes.service';

import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

export function useAssistantGradeScheme(idCourse: number | null, idEnrollment?: number) {
  const [scheme, setScheme] = useState<IAssistantGradeScheme | null>(null);

  const [loading, setLoading] = useState(true);
  const [requestedCourse, setRequestedCourse] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController>();

  const load = useCallback(async () => {
    request.current?.abort();
    setError(undefined);
    setRequestedCourse(idCourse);

    if (!idCourse) {
      setScheme(null);
      setLoading(false);

      return;
    }

    const controller = new AbortController();

    request.current = controller;
    setLoading(true);

    try {
      const data = await getMyAssistantGradeScheme(idCourse, idEnrollment, controller.signal);

      if (!controller.signal.aborted) setScheme(data);
    } catch (cause) {
      if (!controller.signal.aborted) setError(getApiErrorMessage(cause));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [idCourse, idEnrollment]);

  useEffect(() => {
    void load();

    return () => request.current?.abort();
  }, [load]);

  const create = async (data: IAssistantGradeSchemeCreate) => {
    if (!idCourse) {
      throw new Error('Materia no especificada');
    }

    setSaving(true);

    try {
      const created = await createAssistantGradeScheme(idCourse, data, idEnrollment);

      setScheme(created);

      return created;
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (id: number) => {
    setSaving(true);

    try {
      await deleteAssistantGradeScheme(id);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const reactivate = async (id: number) => {
    setSaving(true);

    try {
      await reactivateAssistantGradeScheme(id);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const update = async (idAssistantGradeScheme: number, data: IAssistantGradeSchemeCreate) => {
    setSaving(true);

    try {
      const updated = await updateAssistantGradeScheme(idAssistantGradeScheme, data);

      setScheme(updated);

      return updated;
    } finally {
      setSaving(false);
    }
  };

  return {
    scheme: requestedCourse === idCourse ? scheme : null,
    loading: idCourse !== null && (loading || requestedCourse !== idCourse),
    saving,
    error,
    create,
    update,
    load,
    deactivate,
    reactivate,
  };
}
