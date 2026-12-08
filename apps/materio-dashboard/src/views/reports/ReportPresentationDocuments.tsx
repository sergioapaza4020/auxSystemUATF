import { useRef, useState } from 'react';

import { Alert, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from '@mui/material';

import {
  downloadAllPresentationDocuments,
  downloadPresentationDocument,
  type PresentationDocument,
} from '@/api/reports.service';
import type { ReportFields, ReportWorkspace } from '@/interfaces/reports/report.interface';

const cards = [
  {
    type: 'rotulado',
    title: 'Rotulado',
    button: 'Descargar rotulado',
    description: 'Genera los rotulados para el sobre y el folder de presentación.',
  },
  {
    type: 'carta',
    title: 'Carta de presentación',
    button: 'Descargar carta',
    description: 'Genera la carta formal de entrega del informe de auxiliatura.',
  },
  {
    type: 'dsa',
    title: 'Informe DSA',
    button: 'Descargar informe DSA',
    description: 'Genera el informe de asignatura para la Dirección de Servicios Académicos.',
  },
  {
    type: 'final',
    title: 'Informe final de auxiliatura',
    button: 'Descargar informe final',
    description:
      'Genera el informe semestral de trabajo de auxiliatura, incluyendo evaluación, clases, calificaciones y detalle de asistencia.',
  },
] as const;

export function presentationMissing(
  type: PresentationDocument,
  academic: ReportWorkspace['academic'],
  fields: ReportFields,
  presentation: { careerName?: string; teacherName: string },
  dateValid = true,
  scheduleValid = true,
) {
  const { context, assistant } = academic;
  const directory = fields.recipient?.trim() || fields.recipientTitle?.trim() ? null : academic.presentationRecipient;

  const missing = [
    [context.subject?.trim(), 'Materia'],
    [context.code?.trim(), 'Sigla'],
    [Number.isInteger(context.group), 'Grupo'],
    [context.period?.trim() && context.year, 'Semestre y gestión'],
    [assistant.name?.trim(), 'Nombre del auxiliar'],
    ...(type === 'rotulado'
      ? [
          [presentation.careerName?.trim(), 'Carrera de presentación'],
          [presentation.teacherName.trim(), 'Docente'],
        ]
      : type === 'carta'
        ? [
            [dateValid && fields.deliveryDate, 'Fecha válida de presentación o entrega'],
            [fields.recipient?.trim() || directory?.name, 'Destinatario institucional'],
            [fields.recipientTitle?.trim() || directory?.title, 'Cargo y unidad del destinatario'],
            [assistant.ci?.trim(), 'CI'],
            [assistant.ru?.trim(), 'RU'],
          ]
        : type === 'dsa'
          ? [
              [presentation.careerName?.trim(), 'Carrera de presentación'],
              [presentation.teacherName.trim(), 'Docente'],
              [academic.grades?.scheme, 'Esquema de calificaciones'],
              [academic.students.length > 0, 'Estudiantes matriculados'],
              [academic.sessions !== null, 'Sesiones y permisos de asistencia'],
            ]
          : [
              [presentation.careerName?.trim(), 'Carrera de presentación'],
              [presentation.teacherName.trim(), 'Docente'],
              [academic.grades?.scheme, 'Esquema de calificaciones'],
              [academic.students.length > 0, 'Estudiantes matriculados'],
              [fields.plannedClasses != null && fields.plannedClasses > 0, 'Clases planificadas'],
              [scheduleValid, 'Dos horarios completos y sin superposición'],
              [academic.sessions !== null, 'Sesiones y permisos de asistencia'],
            ]),
  ] as [unknown, string][];

  return missing.filter(([value]) => !value).map(([, label]) => label);
}

export function ReportPresentationDocuments({
  academic,
  presentation,
  fields,
  conflict,
  dateValid,
  scheduleValid,
  confirmSaved,
  onBusy,
}: {
  academic: ReportWorkspace['academic'];
  presentation: { careerName?: string; teacherName: string };
  fields: ReportFields;
  conflict: boolean;
  dateValid: boolean;
  scheduleValid: boolean;
  confirmSaved: () => Promise<{ contextKey: string; version: number } | null>;
  onBusy: (value: boolean) => void;
}) {
  const running = useRef(false);
  const [busy, setBusy] = useState<PresentationDocument | 'all' | null>(null);
  const [phase, setPhase] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ severity: 'success' | 'error'; message: string }>();

  const archiveMissing = cards.flatMap(({ type, title }) =>
    presentationMissing(type, academic, fields, presentation, dateValid, scheduleValid).map(
      (missing) => `${title}: ${missing}`,
    ),
  );

  async function download(type: PresentationDocument) {
    if (
      running.current ||
      conflict ||
      presentationMissing(type, academic, fields, presentation, dateValid, scheduleValid).length
    )
      return;
    running.current = true;
    setBusy(type);
    setPhase('Guardando cambios…');
    onBusy(true);
    setNotice(undefined);

    try {
      const expected = await confirmSaved();

      if (!expected) throw new Error('La descarga requiere confirmar el guardado. Revisa el estado del borrador.');
      setPhase('Generando el documento…');
      await downloadPresentationDocument(academic.context.enrollmentId, type, expected);
      setNotice({ severity: 'success', message: 'Descarga iniciada.' });
    } catch (failure) {
      setNotice({
        severity: 'error',
        message: failure instanceof Error ? failure.message : 'No se pudo generar el documento.',
      });
    } finally {
      running.current = false;
      setBusy(null);
      setPhase(null);
      onBusy(false);
    }
  }

  async function downloadAll() {
    if (running.current || conflict || archiveMissing.length) return;
    running.current = true;
    setBusy('all');
    setPhase('Guardando cambios…');
    onBusy(true);
    setNotice(undefined);

    try {
      const expected = await confirmSaved();

      if (!expected) throw new Error('La descarga requiere confirmar el guardado. Revisa el estado del borrador.');
      setPhase('Generando los cuatro documentos y preparando el archivo ZIP…');
      await downloadAllPresentationDocuments(academic.context.enrollmentId, expected);
      setPhase('Descargando archivo ZIP…');
      setNotice({ severity: 'success', message: 'Descarga del ZIP iniciada.' });
    } catch (failure) {
      setNotice({
        severity: 'error',
        message: failure instanceof Error ? failure.message : 'No se pudo preparar el archivo ZIP.',
      });
    } finally {
      running.current = false;
      setBusy(null);
      setPhase(null);
      onBusy(false);
    }
  }

  return (
    <Stack spacing={2}>
      {cards.map(({ type, title, button, description }) => {
        const missing = presentationMissing(type, academic, fields, presentation, dateValid, scheduleValid);

        return (
          <Card variant='outlined' key={type}>
            <CardContent>
              <Stack spacing={1.5}>
                <Typography variant='h6' component='h3'>
                  {title}
                </Typography>
                <Typography variant='body2'>{description}</Typography>
                <Chip
                  size='small'
                  data-tour={type === 'rotulado' ? 'assistant-reports-document-status' : undefined}
                  sx={{ alignSelf: 'flex-start' }}
                  color={!missing.length && !conflict ? 'success' : 'default'}
                  label={
                    conflict
                      ? 'Borrador desactualizado'
                      : missing.length
                        ? 'Información incompleta'
                        : 'Listo para descargar'
                  }
                />
                {!!missing.length && (
                  <Stack component='ul' sx={{ pl: 4, my: 0 }}>
                    {missing.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </Stack>
                )}
                <Button
                  variant='contained'
                  sx={{ alignSelf: 'flex-start' }}
                  startIcon={<i className='ri-download-2-line' aria-hidden />}
                  disabled={!!missing.length || busy !== null || conflict}
                  onClick={() => void download(type)}
                  data-tour={type === 'rotulado' ? 'assistant-reports-docx' : undefined}
                >
                  {busy === type ? 'Generando documento…' : button}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        );
      })}
      <Card variant='outlined'>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant='h6' component='h3'>
              Los cuatro informes
            </Typography>
            <Typography variant='body2'>Descarga los cuatro documentos oficiales en un único archivo ZIP.</Typography>
            {!!archiveMissing.length && (
              <Alert severity='warning'>
                Completa la información obligatoria antes de descargar el conjunto:
                <Stack component='ul' sx={{ pl: 3, my: 0.5 }}>
                  {archiveMissing.map((missing) => (
                    <li key={missing}>{missing}</li>
                  ))}
                </Stack>
              </Alert>
            )}
            <Button
              fullWidth
              variant='contained'
              startIcon={
                busy === 'all' ? (
                  <CircularProgress size={18} color='inherit' aria-label='Preparando archivo ZIP' />
                ) : (
                  <i className='ri-folder-zip-line' aria-hidden />
                )
              }
              disabled={!!archiveMissing.length || busy !== null || conflict}
              onClick={() => void downloadAll()}
              data-tour='assistant-reports-zip'
            >
              {busy === 'all' ? 'Preparando archivo ZIP…' : 'Descargar todos los informes'}
            </Button>
          </Stack>
        </CardContent>
      </Card>
      <Typography role='status' variant='body2'>
        {busy ? phase : notice?.severity === 'success' ? notice.message : ''}
      </Typography>
      {notice?.severity === 'error' && <Alert severity='error'>{notice.message}</Alert>}
    </Stack>
  );
}
