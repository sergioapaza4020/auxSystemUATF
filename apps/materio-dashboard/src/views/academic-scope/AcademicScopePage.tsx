'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import {
  Alert,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Pagination,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import {
  getAcademicCareers,
  getAcademicCourses,
  getAcademicRecords,
  saveAcademicCourse,
} from '@/api/academic-scope.service';
import type { AcademicRecord, RecordKind, ScopedCourse } from '@/api/academic-scope.service';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/utils/hasPermission';
import { PageLoading } from '@/components/feedback/PageLoading';

const sections: Record<RecordKind, string> = {
  enrollments: 'Estudiantes y auxiliares',
  grades: 'Calificaciones',
  attendance: 'Asistencia',
  reports: 'Informes',
};

const attendanceLabel: Record<string, string> = { PRESENT: 'Presente', ABSENT: 'Ausente', EXCUSED: 'Con permiso' };

function renderRecord(record: AcademicRecord) {
  if ('idGrade' in record) {
    const { user } = record.enrollment;

    return {
      key: record.idGrade,
      name: `${user.name} ${user.lastname}`,
      detail: `${record.activity?.name ?? record.gradeSchemeDetail.gradeItem.name} · ${record.score}`,
    };
  }

  if ('idAttendance' in record) {
    const { user } = record.enrollment;

    return {
      key: record.idAttendance,
      name: `${user.name} ${user.lastname}`,
      detail: `${record.attendanceSession.date} · ${attendanceLabel[record.status] ?? record.status}`,
    };
  }

  if ('role' in record) {
    return {
      key: record.idEnrollment,
      name: `${record.user.name} ${record.user.lastname}`,
      detail: `${record.role === 'STUDENT' ? 'Estudiante' : 'Auxiliar'} · ${record.semester.period}-${record.semester.year}`,
    };
  }

  return {
    key: record.id,
    name: `Informe de la matrícula ${record.enrollmentId}`,
    detail: `Versión ${record.version} · ${new Date(record.updatedAt).toLocaleDateString('es-BO')}`,
  };
}

export default function AcademicScopePage() {
  const { user, loading } = useAuth();
  const canRead = hasPermission(user, 'academic-scope.read');
  const canWrite = !!user?.roles.includes('ADMIN') && hasPermission(user, 'academic-scope.manage-course');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<RecordKind>('enrollments');
  const [recordsPage, setRecordsPage] = useState(1);
  const [selected, setSelected] = useState<ScopedCourse | null>(null);
  const [courses, setCourses] = useState<Awaited<ReturnType<typeof getAcademicCourses>>>();
  const [careers, setCareers] = useState<Awaited<ReturnType<typeof getAcademicCareers>>>([]);
  const [records, setRecords] = useState<Awaited<ReturnType<typeof getAcademicRecords>>>();
  const [courseError, setCourseError] = useState(false);
  const [recordError, setRecordError] = useState(false);
  const [editor, setEditor] = useState<ScopedCourse | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [revision, setRevision] = useState(0);
  const selectedId = selected?.idCourse;

  useEffect(() => {
    if (!canRead) return;
    const request = new AbortController();

    getAcademicCareers(request.signal)
      .then(setCareers)
      .catch(() => undefined);

    return () => request.abort();
  }, [canRead]);

  useEffect(() => {
    if (!canRead) return;
    const request = new AbortController();

    setCourses(undefined);
    setCourseError(false);

    const timer = setTimeout(() => {
      getAcademicCourses(page, search, request.signal)
        .then(setCourses)
        .catch(() => {
          if (!request.signal.aborted) setCourseError(true);
        });
    }, 200);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [canRead, page, search, revision]);

  useEffect(() => {
    if (!canRead || selectedId === undefined) return;
    const request = new AbortController();

    setRecords(undefined);
    setRecordError(false);
    getAcademicRecords(selectedId, kind, recordsPage, request.signal)
      .then(setRecords)
      .catch(() => {
        if (!request.signal.aborted) setRecordError(true);
      });

    return () => request.abort();
  }, [canRead, selectedId, kind, recordsPage]);

  if (loading) return <PageLoading />;
  if (!canRead) return <Alert severity='warning'>No tienes acceso a la consulta académica.</Alert>;

  const openEditor = (value: ScopedCourse | 'new') => {
    setSaveError('');
    setEditor(value);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || saving) return;
    const form = new FormData(event.currentTarget);

    setSaving(true);
    setSaveError('');

    try {
      await saveAcademicCourse(
        {
          name: String(form.get('name')).trim(),
          code: String(form.get('code')).trim(),
          group: Number(form.get('group')),
        },
        editor === 'new' ? undefined : editor.idCourse,
      );
      if (editor !== 'new') setSelected(null);
      setEditor(null);
      setRevision((current) => current + 1);
    } catch {
      setSaveError('No se pudo guardar la materia. Verifica los datos y la asignación administrativa.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={4}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent='space-between'
        alignItems={{ xs: 'start', sm: 'center' }}
        gap={2}
      >
        <Typography variant='h4'>Consulta académica</Typography>
        {canWrite && (
          <Button variant='contained' onClick={() => openEditor('new')}>
            Nueva materia
          </Button>
        )}
      </Stack>
      {careers.length > 0 && (
        <Stack direction='row' gap={1} flexWrap='wrap'>
          {careers.map((career) => (
            <Chip key={career.idCareer} label={career.name} />
          ))}
        </Stack>
      )}
      <Card>
        <CardContent>
          <Stack spacing={2}>
            <TextField
              label='Buscar materia por nombre o código'
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            {courseError ? (
              <Alert severity='error'>No se pudo consultar las materias.</Alert>
            ) : !courses ? (
              <PageLoading />
            ) : courses.data.length ? (
              <List disablePadding>
                {courses.data.map((course) => (
                  <ListItemButton
                    key={course.idCourse}
                    selected={selectedId === course.idCourse}
                    onClick={() => {
                      setRecordsPage(1);
                      setSelected(course);
                    }}
                  >
                    <ListItemText primary={course.name} secondary={`${course.code} · Paralelo ${course.group}`} />
                  </ListItemButton>
                ))}
              </List>
            ) : (
              <Typography color='text.secondary'>No hay materias para esta búsqueda.</Typography>
            )}
            {!!courses && courses.meta.totalPages > 1 && (
              <Pagination count={courses.meta.totalPages} page={page} onChange={(_, value) => setPage(value)} />
            )}
          </Stack>
        </CardContent>
      </Card>
      {selected && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Stack direction='row' flexWrap='wrap' justifyContent='space-between' alignItems='center' gap={1}>
                <Typography variant='h5'>
                  {selected.name} · Paralelo {selected.group}
                </Typography>
                {canWrite && <Button onClick={() => openEditor(selected)}>Editar materia</Button>}
              </Stack>
              <TextField
                select
                label='Registros'
                value={kind}
                onChange={(event) => {
                  setKind(event.target.value as RecordKind);
                  setRecordsPage(1);
                }}
              >
                {Object.entries(sections).map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
              {recordError ? (
                <Alert severity='error'>No se pudieron consultar los registros.</Alert>
              ) : !records ? (
                <PageLoading />
              ) : records.data.length ? (
                <List disablePadding>
                  {records.data.map(renderRecord).map(({ key, name, detail }) => (
                    <ListItem key={key} disableGutters divider>
                      <ListItemText primary={name} secondary={detail} />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography color='text.secondary'>No hay registros disponibles.</Typography>
              )}
              {!!records && records.meta.totalPages > 1 && (
                <Pagination
                  count={records.meta.totalPages}
                  page={recordsPage}
                  onChange={(_, value) => setRecordsPage(value)}
                />
              )}
            </Stack>
          </CardContent>
        </Card>
      )}
      {editor && (
        <Dialog
          open
          onClose={saving ? undefined : () => setEditor(null)}
          fullWidth
          maxWidth='xs'
          aria-labelledby='academic-course-title'
        >
          <Stack component='form' onSubmit={submit}>
            <DialogTitle id='academic-course-title'>
              {editor === 'new' ? 'Nueva materia' : 'Editar materia'}
            </DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 1 }}>
                {saveError && <Alert severity='error'>{saveError}</Alert>}
                <TextField
                  required
                  name='name'
                  label='Nombre'
                  defaultValue={editor === 'new' ? '' : editor.name}
                  disabled={saving}
                />
                <TextField
                  required
                  name='code'
                  label='Código'
                  defaultValue={editor === 'new' ? '' : editor.code}
                  disabled={saving}
                />
                <TextField
                  required
                  name='group'
                  label='Paralelo'
                  type='number'
                  defaultValue={editor === 'new' ? '1' : editor.group}
                  inputProps={{ min: 1, step: 1 }}
                  disabled={saving}
                />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button disabled={saving} onClick={() => setEditor(null)}>
                Cancelar
              </Button>
              <Button disabled={saving} type='submit' variant='contained'>
                Guardar
              </Button>
            </DialogActions>
          </Stack>
        </Dialog>
      )}
    </Stack>
  );
}
