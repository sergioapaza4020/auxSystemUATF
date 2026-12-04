'use client';

import { useEffect, useState } from 'react';

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { isAxiosError } from 'axios';

import { getAuditContext } from '@/api/audit-log.service';
import type { AuditContext, AuditContextSection } from '@/interfaces/audit-log.interface';

const unavailable = 'Registro histórico no disponible';

const roles: Record<string, string> = {
  STUDENT: 'Estudiante',
  ASSISTANT: 'Auxiliar',
  TEACHER: 'Docente',
  DIRECTOR: 'Director',
  DEAN: 'Decano',
};

export function ContextSection({ data, title }: { data: AuditContextSection; title: string }) {
  const fields = [
    ['Materia', data.course && (data.course.label ?? unavailable)],
    ['Código', data.course?.code],
    ['Semestre', data.semester && (data.semester.label ?? unavailable)],
    ['Grupo', data.group],
    ['Carrera', data.career && (data.career.label ?? unavailable)],
    ['Facultad', data.faculty && (data.faculty.label ?? unavailable)],
  ].filter(([, value]) => value != null);

  return (
    <Stack spacing={1}>
      <Typography variant='h6'>{title}</Typography>
      {!fields.length && !data.user && data.enrollmentId == null && (
        <Alert severity='info'>No hay contexto académico registrado.</Alert>
      )}
      {fields.map(([key, value]) => (
        <Typography key={key}>
          <strong>{key}</strong> · {value}
        </Typography>
      ))}
      {(data.user || data.enrollmentId != null) && (
        <Stack spacing={1}>
          <Typography variant='subtitle2'>Usuario asociado</Typography>
          <Typography>{data.user?.label || unavailable}</Typography>
          {data.user && <Typography>ID de usuario · {data.user.id}</Typography>}
          {data.academicRole && (
            <Typography>Rol académico · {roles[data.academicRole] ?? data.academicRole}</Typography>
          )}
          {data.enrollmentId != null && (
            <Typography variant='caption'>
              ID de matrícula · {data.enrollmentId}
              {data.enrollmentAvailable === false ? ` · ${unavailable}` : ''}
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
}

export function AuditContextDialog({ eventId, onClose }: { eventId?: string; onClose: () => void }) {
  const [result, setResult] = useState<{ id: string; data?: AuditContext; error?: string }>();

  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();

    setResult(undefined);
    void getAuditContext(eventId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ id: eventId, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            id: eventId,
            error:
              isAxiosError(error) && error.response?.status === 403
                ? 'No tienes permiso para consultar este contexto.'
                : 'No se pudo consultar el contexto académico.',
          });
      });

    return () => controller.abort();
  }, [eventId]);

  const visible = result?.id === eventId ? result : undefined;

  return (
    <Dialog open={!!eventId} onClose={onClose} fullWidth maxWidth='sm' aria-labelledby='audit-context-title'>
      <DialogTitle id='audit-context-title'>Contexto académico</DialogTitle>
      <DialogContent dividers sx={{ overflowWrap: 'anywhere' }}>
        {!visible && <LinearProgress aria-label='Cargando contexto académico' />}
        {visible?.error && <Alert severity='error'>{visible.error}</Alert>}
        {visible?.data && (
          <Stack spacing={2}>
            <Typography color='text.secondary' variant='body2'>
              El evento conserva los identificadores históricos. Los nombres y vínculos consultados corresponden a los
              registros disponibles actualmente.
            </Typography>
            {visible.data.previous && <ContextSection data={visible.data.previous} title='Contexto anterior' />}
            <ContextSection
              data={visible.data.current}
              title={visible.data.previous ? 'Contexto posterior' : 'Información académica'}
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
