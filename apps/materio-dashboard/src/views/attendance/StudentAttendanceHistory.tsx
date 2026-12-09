'use client';

import { useState } from 'react';

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';

import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/utils/hasPermission';
import { UserRole } from '@/enums/userRole';
import { AttendanceStatus } from '@/enums/attendanceStatus';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';
import type {
  StudentAttendanceHistoryItem,
  StudentAttendanceHistoryQuery,
} from '@/interfaces/attendances/student-attendance-history.interface';
import { useStudentAttendanceHistory } from '@/hooks/attendances/useStudentAttendanceHistory';
import { useDataTable } from '@/hooks/table/useDataTable';
import { PaginationTable, type HeadCell } from '@/components/table';

const modes = {
  MANUAL: 'Manual',
  GEOLOCATION: 'Geolocalización',
  QR: 'Código QR',
  GEOLOCATION_QR: 'QR + geolocalización',
};

const statuses = { PRESENT: 'Presente', ABSENT: 'Ausente explícito', EXCUSED: 'Permiso' };

export const studentHistoryStatus = (row: StudentAttendanceHistoryItem) =>
  row.hasRecord && row.status
    ? statuses[row.status]
    : row.isImplicitAbsence
      ? 'Sin registro · ausencia implícita'
      : 'Sin registro';

const instant = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' }).format(
        new Date(value),
      )
    : 'Sin dato';

const date = (value: string) => value.split('-').reverse().join('/');

const columns = [
  { id: 'date', label: 'Fecha', sortable: true },
] as const satisfies readonly HeadCell<StudentAttendanceHistoryItem>[];

export function canReadStudentAttendanceHistory(
  user: Pick<ICurrentUser, 'idUser' | 'roles' | 'permissions'> | null | undefined,
  enrollment: IEnrollment,
) {
  return (
    !!user &&
    Number.isSafeInteger(enrollment.idEnrollment) &&
    enrollment.idEnrollment > 0 &&
    user.idUser === enrollment.user?.idUser &&
    enrollment.role === UserRole.STUDENT &&
    hasPermission(user, 'enrollment.get-my-enrollment')
  );
}

export function StudentAttendanceHistory({ enrollment, revision = 0 }: { enrollment: IEnrollment; revision?: number }) {
  const { user } = useAuth();

  if (!canReadStudentAttendanceHistory(user, enrollment)) return null;

  return (
    <StudentAttendanceHistoryContent
      key={enrollment.idEnrollment}
      enrollmentId={enrollment.idEnrollment}
      course={enrollment.course.name}
      revision={revision}
    />
  );
}

export function StudentAttendanceHistoryContent({
  enrollmentId,
  course,
  revision = 0,
}: {
  enrollmentId: number;
  course: string;
  revision?: number;
}) {
  const history = useStudentAttendanceHistory(enrollmentId, revision);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const rows = history.result?.data ?? [];
  const selected = rows.find((row) => row.idAttendanceSession === selectedId);

  const table = useDataTable<StudentAttendanceHistoryItem, typeof columns>(rows, 'date', 10, {
    preserveOrder: true,
    remote: { page: history.query.page, limit: history.query.limit, changeQuery: history.changeQuery },
  });

  const filter = (key: keyof StudentAttendanceHistoryQuery, value: string) => {
    setSelectedId(null);
    history.changeQuery({ [key]: value || undefined });
  };

  const stateChip = (row: StudentAttendanceHistoryItem) => (
    <Chip
      size='small'
      label={studentHistoryStatus(row)}
      color={
        row.status === AttendanceStatus.PRESENT
          ? 'success'
          : row.status === AttendanceStatus.EXCUSED
            ? 'info'
            : 'default'
      }
      sx={{ height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 } }}
    />
  );

  return (
    <Card component='section' aria-labelledby='student-history-title'>
      <CardContent>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Typography id='student-history-title' variant='h6'>
            Mis asistencias
          </Typography>
          <Typography variant='body2'>Consulta los registros de asistencia correspondientes a tus materias.</Typography>
          <Typography sx={{ overflowWrap: 'anywhere' }}>{course}</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
            <TextField
              fullWidth
              type='date'
              label='Desde'
              InputLabelProps={{ shrink: true }}
              value={history.query.from ?? ''}
              onChange={(e) => filter('from', e.target.value)}
            />
            <TextField
              fullWidth
              type='date'
              label='Hasta'
              InputLabelProps={{ shrink: true }}
              value={history.query.to ?? ''}
              onChange={(e) => filter('to', e.target.value)}
            />
            <TextField
              fullWidth
              select
              label='Estado'
              value={history.query.status ?? ''}
              onChange={(e) => filter('status', e.target.value)}
            >
              <MenuItem value=''>Todos</MenuItem>
              {Object.entries(statuses).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {value === 'ABSENT' ? 'Ausente (explícito o implícito)' : label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              fullWidth
              select
              label='Modalidad de sesión'
              value={history.query.mode ?? ''}
              onChange={(e) => filter('mode', e.target.value)}
            >
              <MenuItem value=''>Todas</MenuItem>
              {Object.entries(modes).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              fullWidth
              select
              label='Método de registro'
              value={history.query.method ?? ''}
              onChange={(e) => filter('method', e.target.value)}
            >
              <MenuItem value=''>Todos</MenuItem>
              {Object.entries(modes).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Stack direction='row' spacing={1}>
            <Button
              onClick={() => {
                setSelectedId(null);
                history.reset();
              }}
            >
              Restablecer
            </Button>
            <Button onClick={history.refresh} disabled={history.loading}>
              Actualizar
            </Button>
          </Stack>
          <Typography variant='caption'>
            Las sesiones sin marca que computan académicamente se identifican como ausencia implícita; no existe un
            registro de ausencia guardado.
          </Typography>
          {history.loading && <LinearProgress aria-label='Cargando historial de asistencias' />}
          {history.error && (
            <Alert severity='error' action={<Button onClick={history.refresh}>Reintentar</Button>}>
              {history.error}
            </Alert>
          )}
          {!history.loading && !history.error && !rows.length && (
            <Box>
              <Typography fontWeight={600}>Sin asistencias registradas</Typography>
              <Typography>Todavía no tienes registros de asistencia disponibles para esta materia.</Typography>
            </Box>
          )}
          {!!rows.length && (
            <>
              <Box sx={{ display: { xs: 'none', sm: 'block' }, overflowX: 'auto' }}>
                <Table size='small' aria-label='Historial propio de asistencias'>
                  <TableHead>
                    <TableRow>
                      {[
                        'Fecha',
                        'Modalidad de sesión',
                        'Método de registro',
                        'Estado',
                        'Hora de registro',
                        'Detalle',
                      ].map((label) => (
                        <TableCell key={label}>{label}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {table.visibleRows.map((row) => (
                      <TableRow key={row.idAttendanceSession}>
                        <TableCell>{date(row.date)}</TableCell>
                        <TableCell>{modes[row.mode]}</TableCell>
                        <TableCell>{row.registrationMethod ? modes[row.registrationMethod] : 'Sin registro'}</TableCell>
                        <TableCell>{stateChip(row)}</TableCell>
                        <TableCell>{instant(row.markedAt)}</TableCell>
                        <TableCell>
                          <Button
                            onClick={() => setSelectedId(row.idAttendanceSession)}
                            aria-label={`Consultar asistencia del ${date(row.date)}`}
                          >
                            Ver detalle
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              <Stack spacing={1} sx={{ display: { xs: 'flex', sm: 'none' } }}>
                {table.visibleRows.map((row) => (
                  <Box key={row.idAttendanceSession} sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                    <Typography>
                      {date(row.date)} · {modes[row.mode]}
                    </Typography>
                    <Typography>
                      Método: {row.registrationMethod ? modes[row.registrationMethod] : 'Sin registro'}
                    </Typography>
                    {stateChip(row)}
                    <Typography variant='body2'>Registro: {instant(row.markedAt)}</Typography>
                    <Button onClick={() => setSelectedId(row.idAttendanceSession)}>Ver detalle</Button>
                  </Box>
                ))}
              </Stack>
            </>
          )}
          {history.result && (
            <PaginationTable
              count={history.result.meta.total}
              page={table.page}
              rowsPerPage={table.rowsPerPage}
              onPageChange={(event, page) => {
                setSelectedId(null);
                table.handleChangePage(event, page);
              }}
              onRowsPerPageChange={(event) => {
                setSelectedId(null);
                table.handleChangeRowsPerPage(event);
              }}
              disabled={history.loading}
            />
          )}
        </Stack>
        <Dialog
          open={!!selected}
          onClose={() => setSelectedId(null)}
          fullWidth
          maxWidth='sm'
          aria-labelledby='student-history-detail-title'
        >
          <DialogTitle id='student-history-detail-title'>Detalle de asistencia</DialogTitle>
          <DialogContent>
            {selected && (
              <Stack spacing={1} sx={{ overflowWrap: 'anywhere' }}>
                <Typography>{course}</Typography>
                <Typography>Fecha: {date(selected.date)}</Typography>
                <Typography>
                  Horario: {instant(selected.startsAt)} — {instant(selected.endsAt)} · Bolivia
                </Typography>
                <Typography>Modalidad de sesión: {modes[selected.mode]}</Typography>
                <Typography>
                  Método: {selected.registrationMethod ? modes[selected.registrationMethod] : 'Sin registro'}
                </Typography>
                {stateChip(selected)}
                <Typography>Registro: {instant(selected.markedAt)}</Typography>
                <Typography>Tema: {selected.topic?.trim() || 'Sin tema'}</Typography>
                <Typography>
                  {selected.isComputable ? 'Computa académicamente' : 'Todavía no computa académicamente'}
                </Typography>
              </Stack>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setSelectedId(null)}>Cerrar</Button>
          </DialogActions>
        </Dialog>
      </CardContent>
    </Card>
  );
}
