'use client';

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

import { usePathname } from 'next/navigation';

import { Alert, Button, Paper, Stack, Typography } from '@mui/material';

import { AuthContext } from '@/contexts/AuthContext';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';

import { useRegisterContextualTour } from './TourContext';
import { isTourReady, tours } from './tour-registry';
import type { TourId } from './tour-registry';
import { preferenceKey, readPreference, recordPreference } from './tour-storage';
import type { TourRunProps } from './TourRun';

type TourLauncherProps = {
  id: TourId;
  user?: ICurrentUser;
  onRunningChange?: (running: boolean) => void;
};

export function TourLauncher({ id, user, onRunningChange }: TourLauncherProps) {
  const auth = useContext(AuthContext);
  const currentUser = user ?? (auth?.loading ? null : auth?.user);

  return currentUser ? (
    <ScreenTour
      key={`${id}:${currentUser.idUser}:${currentUser.idSession}`}
      id={id}
      userId={currentUser.idUser}
      sessionId={currentUser.idSession}
      onRunningChange={onRunningChange}
    />
  ) : null;
}

type ScreenTourProps = Pick<TourLauncherProps, 'id' | 'onRunningChange'> & { userId: number; sessionId: number };

function ScreenTour({ id, userId, sessionId, onRunningChange }: ScreenTourProps) {
  const pathname = usePathname();
  const onTourRoute = tours[id].route.test(pathname ?? '');

  return pathname && onTourRoute ? (
    <TourControls
      key={pathname}
      id={id}
      userId={userId}
      sessionId={sessionId}
      pathname={pathname}
      onRunningChange={onRunningChange}
    />
  ) : null;
}

const useRegistrationEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function focusHelp() {
  document.querySelector<HTMLElement>('[data-tour="screen-help"]')?.focus({ preventScroll: true });
}

function TourControls({ id, userId, sessionId, pathname, onRunningChange }: ScreenTourProps & { pathname: string }) {
  const anchor = useRef<HTMLDivElement>(null);
  const register = useRegisterContextualTour();
  const [ready, setReady] = useState(false);
  const [invite, setInvite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [Run, setRun] = useState<ComponentType<TourRunProps> | null>(null);
  const request = useRef<AbortController>();
  const key = preferenceKey(userId, id);

  useEffect(() => {
    const screen = anchor.current?.parentElement;

    if (!screen) return;

    const update = () => setReady(isTourReady(id, screen));
    const observer = new MutationObserver(update);

    observer.observe(screen, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-tour-pending', 'aria-hidden', 'inert'],
    });

    // MUI changes ancestor visibility as dialogs enter and leave.
    for (let parent = screen.parentElement; parent; parent = parent.parentElement) {
      observer.observe(parent, { attributes: true, attributeFilter: ['aria-hidden', 'inert'] });
    }

    update();

    return () => observer.disconnect();
  }, [id]);

  useEffect(() => {
    if (ready && !readPreference(key)) {
      recordPreference(key);
      setInvite(true);
    }
  }, [ready, key]);

  useEffect(() => {
    if (!ready) {
      request.current?.abort();
      request.current = undefined;
      setLoading(false);
      setRun(null);
    }

    return () => request.current?.abort();
  }, [ready]);

  useEffect(() => {
    if (Run) return () => onRunningChange?.(false);
  }, [Run, onRunningChange]);

  const finish = useCallback(
    (completed: boolean) => {
      if (completed) recordPreference(key, true);
      setRun(null);
      focusHelp();
    },
    [key],
  );

  const start = useCallback(async () => {
    const screen = anchor.current?.parentElement;

    if (!ready || request.current || Run || !screen || !isTourReady(id, screen)) return;

    const controller = new AbortController();

    request.current = controller;

    recordPreference(key);
    focusHelp();
    setInvite(false);
    setError(false);
    setLoading(true);

    try {
      const { TourRun } = await import('./TourRun');

      if (!controller.signal.aborted && screen.isConnected && isTourReady(id, screen)) {
        onRunningChange?.(true);
        setRun(() => TourRun);
      }
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) {
        request.current = undefined;
        setLoading(false);
      }
    }
  }, [Run, id, key, onRunningChange, ready]);

  useRegistrationEffect(() => {
    if (!ready) return;

    return register({
      id,
      pathname,
      userId,
      sessionId,
      dialog:
        id === 'assistant-course-configuration' || id === 'admin-roles-permissions'
          ? (anchor.current?.closest<HTMLElement>('[role="dialog"]') ?? null)
          : null,
      loading,
      running: Boolean(Run),
      start: () => void start(),
    });
  }, [Run, id, loading, pathname, ready, register, sessionId, start, userId]);

  return (
    <div ref={anchor} hidden={!ready || (!invite && !error)}>
      {ready && (
        <Stack spacing={2} alignItems='flex-start'>
          {invite && (
            <Paper variant='outlined' sx={{ p: 2.5, maxWidth: 480 }}>
              <Typography component='h2' variant='subtitle1' color='text.primary' fontWeight={700}>
                ¿Quieres conocer esta pantalla?
              </Typography>
              <Typography variant='body2' color='text.secondary' sx={{ mt: 0.5 }}>
                Podemos mostrarte sus funciones principales en unos pocos pasos.
              </Typography>
              <Stack direction='row' useFlexGap flexWrap='wrap' spacing={1} sx={{ mt: 1.5 }}>
                <Button
                  variant='contained'
                  onClick={() => void start()}
                  sx={{ minHeight: 44, '[data-mui-color-scheme="dark"] &': { color: 'background.default' } }}
                >
                  Iniciar guía
                </Button>
                <Button
                  onClick={() => {
                    setInvite(false);
                    focusHelp();
                  }}
                  sx={{ minHeight: 44 }}
                >
                  Ahora no
                </Button>
              </Stack>
            </Paper>
          )}
          {error && <Alert severity='error'>No se pudo abrir la guía. Puedes reintentar desde Ayuda.</Alert>}
          {Run && <Run id={id} onFinish={finish} screen={anchor.current?.parentElement} />}
        </Stack>
      )}
    </div>
  );
}
