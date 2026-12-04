'use client';

import { useCallback, useEffect, useState } from 'react';

import { getMyEnrollments } from '@/api/enrollments.service';
import { useAuth } from '@/hooks/useAuth';
import type { IMyEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import { getSessionScope } from '@/utils/getSessionScope';
import { hasPermission } from '@/utils/hasPermission';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

type ListRequest = {
  controller: AbortController;
  promise: Promise<IMyEnrollment[]>;
  subscribers: number;
};

const pending = new Map<string, ListRequest>();
const empty: IMyEnrollment[] = [];

function subscribe(scope: string) {
  let request = pending.get(scope);

  if (!request) {
    const controller = new AbortController();

    const promise = getMyEnrollments(controller.signal).finally(() => {
      if (pending.get(scope)?.controller === controller) pending.delete(scope);
    });

    request = { controller, promise, subscribers: 0 };
    pending.set(scope, request);
  }

  const active = request;

  active.subscribers += 1;

  return {
    promise: active.promise,
    release() {
      active.subscribers -= 1;

      if (active.subscribers === 0 && pending.get(scope) === active) {
        pending.delete(scope);
        active.controller.abort();
      }
    },
  };
}

export function useMyEnrollments() {
  const { user, loading: authLoading } = useAuth();

  const scope =
    !authLoading && user && hasPermission(user, 'enrollment.get-my-enrollments') ? getSessionScope(user) : null;

  const [attempt, setAttempt] = useState(0);

  const [result, setResult] = useState<{
    scope: string;
    attempt: number;
    enrollments?: IMyEnrollment[];
    error?: string;
  }>();

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    setResult(undefined);
    if (scope === null) return;

    const request = subscribe(scope);
    let current = true;

    void request.promise.then(
      (enrollments) => {
        if (current) setResult({ scope, attempt, enrollments });
      },
      (cause) => {
        if (current) setResult({ scope, attempt, error: getApiErrorMessage(cause) });
      },
    );

    return () => {
      current = false;
      request.release();
    };
  }, [scope, attempt]);

  const current = scope !== null && result?.scope === scope && result.attempt === attempt ? result : undefined;

  return {
    enrollments: current?.enrollments ?? empty,
    error: current?.error,
    loading: authLoading || (scope !== null && !current),
    canRead: scope !== null,
    retry,
    user,
  };
}
