'use client';

import { useEffect, useState } from 'react';

import { isAxiosError } from 'axios';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
  LinearProgress,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

import { getAuditDetail, getAuditPage } from '@/api/audit-log.service';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/utils/hasPermission';
import { useDataTable } from '@/hooks/table/useDataTable';
import type { AuditDetail, AuditPage, AuditRow, AuditOption } from '@/interfaces/audit-log.interface';
import { DateField } from '@/components/DateField';
import { AuditLookup } from './AuditLookup';
import { AuditContextDialog } from './AuditContextDialog';
import { AuditDiff } from './AuditDiff';

const columns = [{ id: 'occurredAt', label: 'Fecha y hora', sortable: true }] as const;

const options = {
  module: ['GRADES', 'ATTENDANCE', 'GRADE_SCHEMES', 'AUTHORIZATION', 'USERS', 'ENROLLMENTS', 'ACTIVITIES'],
  action: ['CREATE', 'UPDATE', 'DELETE', 'REFERENCE', 'RESULT'],
  entityType: [
    'GRADE',
    'ATTENDANCE',
    'ATTENDANCE_SESSION',
    'GRADE_SCHEME',
    'GRADE_ITEM',
    'COURSE_GRADE_SCHEME',
    'ROLE',
    'PERMISSION',
    'USER_ROLE',
    'ROLE_PERMISSION',
    'USER_SESSION',
    'PASSWORD_RECOVERY',
    'USER',
    'ENROLLMENT',
    'ACTIVITY',
    'BULK_IMPORT',
  ],
  outcome: ['CONFIRMED', 'REJECTED', 'FAILED', 'PARTIAL'],
};

const names: Record<string, string> = {
  GRADES: 'Calificaciones',
  ATTENDANCE: 'Asistencia',
  GRADE_SCHEMES: 'Ponderaciones',
  AUTHORIZATION: 'Autorización',
  USERS: 'Usuarios',
  ENROLLMENTS: 'Matrículas',
  ACTIVITIES: 'Actividades',
  CREATE: 'Creación',
  UPDATE: 'Cambio',
  DELETE: 'Eliminación',
  REFERENCE: 'Referencia',
  RESULT: 'Resultado',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Rechazado',
  FAILED: 'Fallido',
  PARTIAL: 'Parcial',
  GRADE: 'Nota',
  ATTENDANCE_SESSION: 'Sesión de asistencia',
  GRADE_SCHEME: 'Esquema',
  GRADE_ITEM: 'Ítem de calificación',
  COURSE_GRADE_SCHEME: 'Esquema de materia',
  ROLE: 'Rol',
  PERMISSION: 'Permiso',
  USER_ROLE: 'Asignación de rol',
  ROLE_PERMISSION: 'Asignación de permiso',
  USER_SESSION: 'Sesión de usuario',
  PASSWORD_RECOVERY: 'Recuperación de contraseña',
  USER: 'Usuario',
  ENROLLMENT: 'Matrícula',
  ACTIVITY: 'Actividad',
  BULK_IMPORT: 'Importación masiva',
  topic: 'Tema',
  activity: 'Actividad',
  observation: 'Observación',
  description: 'Descripción',
  name: 'Nombre',
};

const label = (value: string) => (Object.hasOwn(names, value) ? names[value] : value);
const when = (row: AuditRow) => new Date(row.occurredAt).toLocaleString();

export function auditResponsible(row: Pick<AuditRow, 'actorType' | 'actorId' | 'executorId' | 'responsibleUser'>) {
  if (row.actorType === 'USER') return row.responsibleUser?.name ?? 'Usuario no disponible';
  if (row.actorType !== 'SERVICE') return 'Actor desconocido';
  if (row.executorId === 'USER_IMPORT_WORKER') return 'Servicio de importación de usuarios';
  if (row.executorId === 'ADMIN_CLI') return 'Herramienta administrativa';

  return 'Servicio del sistema';
}

const lookups = [
  ['actorId', 'Usuario', 'users'],
  ['courseId', 'Materia', 'courses'],
  ['facultyId', 'Facultad', 'faculties'],
  ['careerId', 'Carrera', 'careers'],
  ['semesterId', 'Semestre', 'semesters'],
] as const;

export function auditDateRange(from: string, to: string) {
  if (from && to && from > to) throw new Error('La fecha Desde debe ser anterior o igual a Hasta.');
  const range: Record<string, string> = {};

  if (from) range.from = new Date(`${from}T00:00:00`).toISOString();

  if (to) {
    const end = new Date(`${to}T00:00:00`);

    end.setDate(end.getDate() + 1);
    range.to = end.toISOString();
  }

  return range;
}

function errorText(error: unknown, detail = false) {
  if (!isAxiosError(error)) return 'No se pudo consultar la auditoría.';

  switch (error.response?.status) {
    case 401:
      return 'Tu sesión expiró. Vuelve a iniciar sesión.';
    case 403:
      return 'No tienes permiso para consultar el registro.';
    case 404:
      return detail ? 'El detalle no está disponible.' : 'El registro no está disponible.';
    case 400:
      return 'Revisa las fechas, los identificadores o vuelve a aplicar los filtros.';
    default:
      return 'No se pudo conectar con el registro de auditoría.';
  }
}

export function AuditView() {
  const [lookupValues, setLookupValues] = useState<Record<string, AuditOption | null>>({});
  const [dateErrors, setDateErrors] = useState<Record<string, boolean>>({});
  const [filterError, setFilterError] = useState('');
  const [contextEvent, setContextEvent] = useState<string>();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [page, setPage] = useState<AuditPage>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>();
  const [detail, setDetail] = useState<AuditDetail>();
  const [detailError, setDetailError] = useState('');
  const cursor = history[history.length - 1];

  useEffect(() => {
    const controller = new AbortController();

    setBusy(true);
    setError('');
    setPage(undefined);
    getAuditPage(filters, cursor, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setPage(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(errorText(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });

    return () => controller.abort();
  }, [filters, cursor]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();

    getAuditDetail(selected, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDetail(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setDetailError(errorText(reason, true));
      });

    return () => controller.abort();
  }, [selected]);

  const pageSize = Number(filters.limit ?? 50);

  function commit(next: Record<string, string>) {
    setHistory([undefined]);
    setFilters((previous) =>
      Object.entries(next).length === Object.entries(previous).length &&
      Object.entries(next).every(([key, value]) => previous[key] === value)
        ? previous
        : next,
    );
  }

  function apply() {
    const { from, to, ...entries } = draft;

    try {
      if (Object.values(dateErrors).some(Boolean)) throw new Error('Corrige las fechas antes de aplicar los filtros.');

      const selectedIds = Object.fromEntries(
        Object.entries(lookupValues).flatMap(([key, item]) => (item ? [[key, String(item.id)]] : [])),
      );

      setFilterError('');
      commit({
        ...Object.fromEntries(Object.entries(entries).filter(([, value]) => value.trim())),
        ...selectedIds,
        ...auditDateRange(from ?? '', to ?? ''),
        ...(pageSize !== 50 ? { limit: String(pageSize) } : {}),
      });
    } catch (reason) {
      setFilterError(reason instanceof Error ? reason.message : 'Revisa las fechas.');
    }
  }

  const calendar = (key: 'from' | 'to', label: string) => (
    <DateField
      key={key}
      label={label}
      size='small'
      fullWidth
      value={draft[key] ?? ''}
      minDate={key === 'to' ? draft.from : undefined}
      onValidityChange={(valid) => setDateErrors((previous) => ({ ...previous, [key]: !valid }))}
      onChange={(value) => setDraft((previous) => ({ ...previous, [key]: value }))}
    />
  );

  const table = useDataTable<AuditRow, typeof columns>(page?.data ?? [], 'occurredAt', pageSize, {
    remote: { page: history.length, limit: pageSize, changeQuery: () => undefined },
  });

  return (
    <Card>
      <CardHeader
        title='Registro de auditoría'
        subheader='Consulta el historial de operaciones académicas y administrativas autorizadas.'
      />
      <CardContent>
        <Box
          component='form'
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
            }}
          >
            {calendar('from', 'Desde')}
            {calendar('to', 'Hasta')}
            {Object.entries(options).map(([name, items]) => (
              <TextField
                key={name}
                size='small'
                select
                label={{ module: 'Módulo', action: 'Acción', entityType: 'Entidad', outcome: 'Resultado' }[name]}
                value={draft[name] ?? ''}
                onChange={(e) => setDraft((previous) => ({ ...previous, [name]: e.target.value }))}
              >
                <MenuItem value=''>Todos</MenuItem>
                {items.map((item) => (
                  <MenuItem key={item} value={item}>
                    {label(item)}
                  </MenuItem>
                ))}
              </TextField>
            ))}
            {lookups.map(([key, title, kind]) => (
              <AuditLookup
                key={key}
                kind={kind}
                label={title}
                value={lookupValues[key] ?? null}
                onChange={(item) => setLookupValues((previous) => ({ ...previous, [key]: item }))}
              />
            ))}
          </Box>
          <Stack direction='row' gap={2} sx={{ mt: 2, mb: 3 }}>
            <Button type='submit' variant='contained'>
              Aplicar filtros
            </Button>
            <Button
              onClick={() => {
                setDraft({});
                setLookupValues({});
                setDateErrors({});
                setFilterError('');
                commit(pageSize !== 50 ? { limit: String(pageSize) } : {});
              }}
            >
              Limpiar filtros
            </Button>
          </Stack>
        </Box>
        {filterError && <Alert severity='warning'>{filterError}</Alert>}
        {busy && <LinearProgress aria-label='Cargando auditoría' />}
        {error && <Alert severity='error'>{error}</Alert>}
        {!busy && !error && !table.visibleRows.length && (
          <Alert severity='info'>Sin registros para estos filtros.</Alert>
        )}
        {!!table.visibleRows.length && (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size='small' aria-label='Registro de auditoría' sx={{ minWidth: 960 }}>
              <TableHead>
                <TableRow>
                  {[
                    'Fecha y hora',
                    'Responsable',
                    'Módulo',
                    'Acción',
                    'Entidad',
                    'Contexto académico',
                    'Resultado',
                    'Detalles',
                  ].map((title) => (
                    <TableCell key={title}>{title}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {table.visibleRows.map((row) => (
                  <TableRow key={row.eventId}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{when(row)}</TableCell>
                    <TableCell>
                      <Stack>
                        <Typography variant='body2'>{auditResponsible(row)}</Typography>
                        {row.actorType === 'USER' && row.actorId != null && (
                          <Typography variant='caption' color='text.secondary'>
                            ID: {row.actorId}
                          </Typography>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>{label(row.module)}</TableCell>
                    <TableCell>
                      <Chip
                        size='small'
                        label={label(row.action)}
                        color={row.action === 'CREATE' ? 'success' : row.action === 'DELETE' ? 'error' : 'info'}
                      />
                    </TableCell>
                    <TableCell sx={{ overflowWrap: 'anywhere' }}>
                      {label(row.entityType)} #{row.entityId}
                    </TableCell>
                    <TableCell>
                      <Button size='small' onClick={() => setContextEvent(row.eventId)}>
                        Ver contexto
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size='small'
                        label={label(row.outcome)}
                        color={row.outcome === 'CONFIRMED' ? 'success' : 'warning'}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        size='small'
                        onClick={() => {
                          setDetail(undefined);
                          setDetailError('');
                          setSelected(row.eventId);
                        }}
                      >
                        Ver detalle
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent='space-between'
          alignItems={{ sm: 'center' }}
          spacing={2}
          sx={{ px: 3, py: 2, borderTop: 1, borderColor: 'divider' }}
        >
          <Typography role='status' variant='body2' color='text.secondary'>
            {table.visibleRows.length} registros visibles
          </Typography>
          <Stack direction='row' useFlexGap flexWrap='wrap' alignItems='center' spacing={1}>
            <TextField
              select
              label='Filas por página'
              size='small'
              value={pageSize}
              disabled={busy}
              onChange={(event) => commit({ ...filters, limit: event.target.value })}
            >
              {[10, 25, 50, 100].map((size) => (
                <MenuItem key={size} value={size}>
                  {size}
                </MenuItem>
              ))}
            </TextField>
            <Button
              disabled={busy || history.length < 2}
              onClick={() => setHistory((previous) => previous.slice(0, -1))}
            >
              Anterior
            </Button>
            <Button
              disabled={busy || !page?.meta.nextCursor}
              onClick={() => {
                const next = page?.meta.nextCursor;

                if (next) setHistory((previous) => (previous.at(-1) === cursor ? [...previous, next] : previous));
              }}
            >
              Siguiente
            </Button>
          </Stack>
        </Stack>
      </CardContent>
      <AuditContextDialog eventId={contextEvent} onClose={() => setContextEvent(undefined)} />
      <Dialog
        open={!!selected}
        onClose={() => setSelected(undefined)}
        fullWidth
        maxWidth='md'
        aria-labelledby='audit-detail-title'
      >
        <DialogTitle id='audit-detail-title'>
          {detail ? `${label(detail.action)} · ${label(detail.module)}` : 'Detalle de auditoría'}
        </DialogTitle>
        <DialogContent dividers>
          {detailError && <Alert severity='error'>{detailError}</Alert>}
          {!detail && !detailError && <LinearProgress aria-label='Cargando detalle' />}
          {detail && (
            <Stack spacing={2} sx={{ overflowWrap: 'anywhere' }}>
              <Typography>
                {when(detail)} · {auditResponsible(detail)} · {label(detail.outcome)}
              </Typography>
              <Typography>
                {label(detail.entityType)} #{detail.entityId}
              </Typography>
              <Typography variant='body2'>Evento {detail.eventId}</Typography>
              {detail.operationId && <Typography variant='body2'>Operación {detail.operationId}</Typography>}
              {detail.correlationId && <Typography variant='body2'>Correlación {detail.correlationId}</Typography>}
              {detail.attendanceAuditEventId != null && (
                <Alert severity='info'>Referencia al historial combinado #{detail.attendanceAuditEventId}</Alert>
              )}
              {!!detail.concealedChanges.length && (
                <Typography variant='body2'>
                  Cambios sin valores visibles: {detail.concealedChanges.map(label).join(', ')}
                </Typography>
              )}
              {detail.membership && (detail.membership.added.length > 0 || detail.membership.removed.length > 0) && (
                <Typography variant='body2'>
                  Agregados: {detail.membership.added.join(', ') || '—'} · Retirados:{' '}
                  {detail.membership.removed.join(', ') || '—'}
                </Typography>
              )}
              <AuditDiff before={detail.before} after={detail.after} action={detail.action} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelected(undefined)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

export function AuditConsole() {
  const { user, loading } = useAuth();

  if (loading) return <LinearProgress aria-label='Verificando acceso' />;
  if (!user?.roles.includes('SUPERADMIN') || !hasPermission(user, 'audit-log.read'))
    return <Alert severity='warning'>No tienes permiso para consultar el registro de auditoría.</Alert>;

  return <AuditView />;
}
