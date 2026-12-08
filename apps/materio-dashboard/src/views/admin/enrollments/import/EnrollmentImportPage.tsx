'use client';

import { useRef, useState } from 'react';

import { useRouter } from 'next/navigation';

import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  LinearProgress,
  Paper,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Typography,
} from '@mui/material';

import {
  downloadEnrollmentImportTemplate,
  importEnrollments,
  previewEnrollmentImport,
} from '@/api/enrollments.service';
import { useAuth } from '@/hooks/useAuth';
import { useEnrollmentImportContext } from '@/hooks/enrollments/useEnrollmentImportContext';
import { TourLauncher } from '@/components/tours/TourLauncher';
import { hasPermission } from '@/utils/hasPermission';
import { canImportEnrollmentStudents } from '@/utils/enrollmentImportAccess';
import { formatImportFileSize, validateImportFile } from '@/utils/importFile';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import type {
  IEnrollmentImportPreview,
  IEnrollmentImportResult,
} from '@/interfaces/enrollments/enrollment-import.interface';
import { EnrollmentImportReviewTable } from './EnrollmentImportReviewTable';
import { canConfirmEnrollmentImport } from './enrollment-import';

function Destination({ enrollment }: { enrollment: IEnrollment }) {
  return (
    <Box>
      <Typography variant='h6'>{enrollment.course.name}</Typography>
      <Typography color='text.secondary'>
        {enrollment.course.code} · Gestión {enrollment.semester.year} · Semestre {enrollment.semester.period} · Grupo{' '}
        {enrollment.course.group}
      </Typography>
    </Box>
  );
}

export function EnrollmentImportPage({ idEnrollment }: { idEnrollment: number }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const validId = Number.isSafeInteger(idEnrollment) && idEnrollment > 0;
  const allowed = hasPermission(user, 'enrollment.create');
  const canRead = hasPermission(user, 'enrollment.get-my-enrollment');
  const context = useEnrollmentImportContext(idEnrollment, !authLoading && allowed && canRead && validId);
  const { enrollment } = context;
  const backPath = validId ? `/dashboard/enrollments/${idEnrollment}` : '/dashboard';
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<IEnrollmentImportPreview | null>(null);
  const [result, setResult] = useState<IEnrollmentImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const lock = useRef(false);
  const step = result ? 2 : preview ? 1 : 0;
  const canImport = canConfirmEnrollmentImport(preview);

  const run = async (action: () => Promise<void>) => {
    if (lock.current || !enrollment || !canImportEnrollmentStudents(user, enrollment)) return;
    lock.current = true;
    setBusy(true);
    setError('');

    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error && !('isAxiosError' in cause) ? cause.message : getApiErrorMessage(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const reset = () => {
    if (lock.current) return;
    setFile(null);
    setPreview(null);
    setResult(null);
    setError('');
    setConfirm(false);
  };

  const target = enrollment
    ? { courseId: enrollment.course.idCourse, semesterId: enrollment.semester.idSemester }
    : null;

  const download = () => {
    if (!target) return;
    void run(async () => {
      const blob = await downloadEnrollmentImportTemplate(target);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = url;
      anchor.download = 'plantilla-matriculas.xlsx';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  };

  const review = () => {
    if (!file || !target || lock.current) return;
    const validation = validateImportFile(file);

    if (validation) {
      setError(validation);

      return;
    }

    void run(async () => setPreview(await previewEnrollmentImport(file, target)));
  };

  const submit = () => {
    if (!canImport || !preview || lock.current) return;
    setConfirm(false);
    void run(async () => setResult(await importEnrollments(preview.operationId)));
  };

  const back = (
    <Button disabled={busy} onClick={() => router.push(backPath)} startIcon={<i className='ri-arrow-left-line' />}>
      Volver a estudiantes
    </Button>
  );

  if (authLoading) return <LinearProgress aria-label='Cargando permisos' />;
  if (!validId) return <Alert severity='error'>La matrícula de origen no es válida.</Alert>;
  if (!allowed || !canRead)
    return (
      <Stack spacing={3}>
        <Box>{back}</Box>
        <Alert severity='warning'>No tienes permiso para importar estudiantes o consultar esta matrícula.</Alert>
      </Stack>
    );
  if (context.loading) return <LinearProgress aria-label='Cargando materia y semestre' />;
  if (context.error || !enrollment)
    return (
      <Stack spacing={3}>
        <Box>{back}</Box>
        <Alert severity='error' action={<Button onClick={context.retry}>Reintentar</Button>}>
          {context.error || 'No se encontró la matrícula de origen.'}
        </Alert>
      </Stack>
    );
  if (!canImportEnrollmentStudents(user, enrollment))
    return (
      <Stack spacing={3}>
        <Box>{back}</Box>
        <Alert severity='warning'>
          Necesitas una matrícula de auxiliar propia y activa, en una materia y un semestre activos.
        </Alert>
      </Stack>
    );

  return (
    <Stack spacing={3}>
      <Box>{back}</Box>
      <Box>
        <Typography variant='h4' component='h1' data-tour='admin-import-heading'>
          Importar estudiantes
        </Typography>
        <Typography color='text.secondary'>Matricula múltiples estudiantes mediante un archivo Excel.</Typography>
      </Box>
      {!busy && !confirm && <TourLauncher id='admin-bulk-import' />}
      <Stepper data-tour='admin-import-stages' activeStep={step} alternativeLabel>
        {['Configuración', 'Revisión', 'Resultado'].map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>
      <Paper variant='outlined' sx={{ p: { xs: 3, md: 5 }, borderRadius: 2 }}>
        <Stack spacing={3}>
          <Typography variant='h6' data-tour={step === 0 ? 'admin-import-operation' : undefined}>
            {step === 1 ? 'Resumen de la importación' : 'Materia destino'}
          </Typography>
          <Destination enrollment={enrollment} />
          {step === 1 && preview && file && (
            <>
              <Divider />
              <Box>
                <Typography color='text.secondary' variant='body2'>
                  Archivo
                </Typography>
                <Typography sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography>
                <Typography variant='body2' color='text.secondary'>
                  {formatImportFileSize(file.size)} · {preview.total} filas detectadas
                </Typography>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ flexWrap: 'wrap', gap: 2 }}>
                {[
                  { label: 'Total', value: preview.total, color: 'primary.main' },
                  { label: 'Cuentas nuevas', value: preview.newAccounts ?? 0, color: 'success.main' },
                  {
                    label: 'Cuentas existentes',
                    value: preview.existingAccounts ?? preview.valid - (preview.skipped ?? 0),
                    color: 'primary.main',
                  },
                  { label: 'Ya matriculados', value: preview.skipped ?? 0, color: 'text.secondary' },
                  { label: 'Con errores', value: preview.invalid, color: 'error.main' },
                ].map((item) => (
                  <Paper variant='outlined' key={item.label} sx={{ flex: 1, p: 3 }}>
                    <Typography variant='h4' color={item.color}>
                      {item.value}
                    </Typography>
                    <Typography color='text.secondary'>{item.label}</Typography>
                  </Paper>
                ))}
              </Stack>
            </>
          )}
          {busy && (
            <Box role='status'>
              <Typography variant='body2' sx={{ mb: 1 }}>
                {step === 1 ? 'Matriculando estudiantes…' : 'Procesando solicitud…'}
              </Typography>
              <LinearProgress />
            </Box>
          )}
          {error && (
            <Alert severity='error' sx={{ whiteSpace: 'pre-line' }}>
              {error}
            </Alert>
          )}
          {step === 0 && (
            <>
              <Alert severity='info' data-tour='admin-import-instructions'>
                La plantilla usa Nombres, Apellidos, CI, RU y Email. Para cuentas nuevas completa todos los campos: el
                usuario será el RU y la contraseña inicial será el CI. Las cuentas existentes se identifican por RU y se
                conservan sin cambios. También se admite la plantilla antigua RU. Los estudiantes ya matriculados se
                omiten.
              </Alert>
              <Box>
                <Button
                  variant='outlined'
                  disabled={busy}
                  onClick={download}
                  data-tour='admin-import-template'
                  startIcon={<i className='ri-download-line' />}
                >
                  Descargar plantilla
                </Button>
              </Box>
              <Paper variant='outlined' sx={{ p: 3, borderStyle: 'dashed' }}>
                <Stack spacing={2} alignItems='flex-start'>
                  <Typography>Archivo Excel (.xlsx), máximo 5 MB</Typography>
                  <Button component='label' data-tour='admin-import-file' variant='outlined' disabled={busy}>
                    {file ? 'Cambiar archivo' : 'Seleccionar archivo'}
                    <input
                      type='file'
                      accept='.xlsx'
                      aria-label='Seleccionar archivo Excel de estudiantes'
                      disabled={busy}
                      style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}
                      onChange={(event) => {
                        const selected = event.target.files?.[0];

                        event.target.value = '';
                        if (!selected || lock.current) return;
                        const validation = validateImportFile(selected);

                        setError(validation);
                        setFile(validation ? null : selected);
                      }}
                    />
                  </Button>
                  {file && (
                    <Typography variant='body2' sx={{ overflowWrap: 'anywhere' }}>
                      {file.name} · {formatImportFileSize(file.size)}
                    </Typography>
                  )}
                </Stack>
              </Paper>
              <Box sx={{ textAlign: 'right' }}>
                <Button variant='contained' disabled={!file || busy} data-tour='admin-import-validate' onClick={review}>
                  Revisar archivo
                </Button>
              </Box>
            </>
          )}
          {step === 1 && preview && (
            <>
              <Alert
                data-tour={preview.invalid > 0 ? 'admin-import-issues' : 'admin-import-review'}
                severity={preview.invalid > 0 ? 'warning' : 'success'}
              >
                {preview.invalid > 0
                  ? `Se encontraron ${preview.invalid} filas con errores. Corrige el archivo y vuelve a revisarlo. No se matriculará ningún estudiante mientras existan errores.`
                  : 'El archivo no contiene filas inválidas y está listo para matricular.'}
              </Alert>
              <EnrollmentImportReviewTable key={preview.operationId} preview={preview} busy={busy} />
              <Divider />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent='space-between'>
                <Button variant='outlined' disabled={busy} onClick={reset}>
                  Elegir otro archivo
                </Button>
                <Button
                  variant='contained'
                  disabled={busy || !canImport}
                  data-tour={canImport ? 'admin-import-confirm' : undefined}
                  onClick={() => setConfirm(true)}
                >
                  Confirmar importación
                </Button>
              </Stack>
            </>
          )}
          {step === 2 && result && (
            <Stack spacing={3} alignItems='center' textAlign='center'>
              <Box sx={{ color: 'success.main', fontSize: 48 }} aria-hidden='true'>
                ✓
              </Box>
              <Typography variant='h5' component='h2' data-tour='admin-import-result'>
                Matrícula completada
              </Typography>
              <Typography>{result.imported} matrículas creadas.</Typography>
              <Typography>
                {result.accountsCreated ?? 0} cuentas creadas · {result.accountsReused ?? result.imported} cuentas
                existentes reutilizadas · {result.skipped ?? 0} matrículas ya existentes omitidas · {result.errors ?? 0}{' '}
                errores.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Button variant='outlined' onClick={reset}>
                  Importar otro archivo
                </Button>
                <Button variant='contained' onClick={() => router.push(backPath)}>
                  Volver a estudiantes
                </Button>
              </Stack>
            </Stack>
          )}
        </Stack>
      </Paper>
      <Dialog
        open={confirm}
        fullWidth
        maxWidth='sm'
        aria-labelledby='confirm-enrollment-import-title'
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
      >
        <DialogTitle id='confirm-enrollment-import-title'>Confirmar matriculación</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Destination enrollment={enrollment} />
            <DialogContentText>
              Se crearán hasta {(preview?.valid ?? 0) - (preview?.skipped ?? 0)} matrículas y{' '}
              {preview?.newAccounts ?? 0} cuentas nuevas en esta materia y semestre. Las cuentas existentes no se
              modificarán. Se revalidará el estado actual al confirmar.
            </DialogContentText>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setConfirm(false)}>
            Cancelar
          </Button>
          <Button variant='contained' disabled={busy || !canImport} onClick={submit}>
            Confirmar matriculación
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
