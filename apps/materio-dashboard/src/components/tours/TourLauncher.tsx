'use client';

import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

import { usePathname } from 'next/navigation';

import { Alert, Button, Paper, Stack, Typography } from '@mui/material';

import { AuthContext } from '@/contexts/AuthContext';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';

import { isTourReady, tours } from './tour-registry';
import type { TourId } from './tour-registry';
import { preferenceKey, readPreference, recordPreference } from './tour-storage';
import type { TourRunProps } from './TourRun';

export function TourLauncher({ id, user }: { id: TourId; user?: ICurrentUser }) {
  const auth = useContext(AuthContext);
  const currentUser = user ?? (auth?.loading ? null : auth?.user);

  return currentUser ? (
    <ScreenTour key={`${id}:${currentUser.idUser}:${currentUser.idSession}`} id={id} userId={currentUser.idUser} />
  ) : null;
}

function ScreenTour({ id, userId }: { id: TourId; userId: number }) {
  const pathname = usePathname();
  const onTourRoute = tours[id].route.test(pathname ?? '');

  return onTourRoute ? <TourControls key={pathname} id={id} userId={userId} /> : null;
}

function TourControls({ id, userId }: { id: TourId; userId: number }) {
  const anchor = useRef<HTMLDivElement>(null);
  const help = useRef<HTMLButtonElement>(null);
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
      attributeFilter: ['data-tour-pending'],
    });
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

  const finish = useCallback(
    (completed: boolean) => {
      if (completed) recordPreference(key, true);
      setRun(null);
      help.current?.focus({ preventScroll: true });
    },
    [key],
  );

  async function start() {
    if (!ready || request.current || Run) return;
    const controller = new AbortController();

    request.current = controller;
    const screen = anchor.current?.parentElement;

    recordPreference(key);
    help.current?.focus({ preventScroll: true });
    setInvite(false);
    setError(false);
    setLoading(true);

    try {
      const { TourRun } = await import('./TourRun');

      if (!controller.signal.aborted && screen && isTourReady(id, screen)) setRun(() => TourRun);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) {
        request.current = undefined;
        setLoading(false);
      }
    }
  }

  return (
    <div ref={anchor} hidden={!ready}>
      {ready && (
        <Stack spacing={2} alignItems='flex-start'>
          <Button
            ref={help}
            data-tour='screen-help'
            startIcon={<i className='ri-question-line' aria-hidden />}
            onClick={() => void start()}
            aria-disabled={loading || Boolean(Run)}
            aria-busy={loading}
            aria-label='Ayuda: ¿Cómo funciona esta pantalla?'
            sx={{ minHeight: 44 }}
          >
            Ayuda
          </Button>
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
                    help.current?.focus();
                  }}
                  sx={{ minHeight: 44 }}
                >
                  Ahora no
                </Button>
              </Stack>
            </Paper>
          )}
          {error && <Alert severity='error'>No se pudo abrir la guía. Puedes reintentar desde Ayuda.</Alert>}
          {Run && <Run id={id} onFinish={finish} />}
        </Stack>
      )}
    </div>
  );
}
