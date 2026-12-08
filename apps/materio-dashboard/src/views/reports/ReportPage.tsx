'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useRouter } from 'next/navigation';

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  Chip,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { visuallyHidden } from '@mui/utils';

import { getReportContexts, getReportWorkspace } from '@/api/reports.service';
import { DateField } from '@/components/DateField';
import Link from '@/components/Link';
import SectionNavigation, { getScrollRoot } from '@/components/SectionNavigation';
import { TourLauncher } from '@/components/tours/TourLauncher';
import { useReportDraft } from '@/hooks/reports/useReportDraft';
import { useReportSessionMetadata } from '@/hooks/reports/useReportSessionMetadata';
import { ReportPresentationDocuments } from './ReportPresentationDocuments';
import { ReportScheduleEditor } from './ReportScheduleEditor';
import { ReportSessionMetadataEditor } from './ReportSessionMetadataEditor';
import { ReportContactLinkList } from './ReportContactLinkList';
import { ReportRequiredWarnings } from './ReportRequiredWarnings';
import type {
  ReportClassFields,
  ReportContext,
  ReportFields,
  ReportWorkspace,
} from '@/interfaces/reports/report.interface';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/utils/hasPermission';

const sections = [
  { id: 'general', label: 'Datos generales' },
  { id: 'planning', label: 'Horarios' },
  { id: 'sessions', label: 'Sesiones registradas' },
  { id: 'complement', label: 'Información complementaria' },
  { id: 'academic', label: 'Calificaciones y asistencias' },
  { id: 'review', label: 'Revisión y documentos' },
] as const;

const sessionStates: Record<string, string> = {
  DRAFT: 'Borrador',
  SCHEDULED: 'Programada',
  OPEN: 'Abierta',
  CLOSED: 'Cerrada',
  CANCELLED: 'Cancelada',
};

const modes: Record<string, string> = {
  MANUAL: 'Manual',
  QR: 'QR',
  GEOLOCATION: 'Geolocalización',
  GEOLOCATION_QR: 'Geolocalización y QR',
};

function Section({ index, children }: { index: number; children: ReactNode }) {
  const { id, label } = sections[index];

  return (
    <Card component='section' id={id} aria-labelledby={`${id}-heading`} tabIndex={-1}>
      <CardContent>
        <Stack spacing={3}>
          <Typography component='h2' variant='h5' id={`${id}-heading`} sx={index === 0 ? visuallyHidden : undefined}>
            {label}
          </Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

function TextInput({
  label,
  value,
  onChange,
  limit = 12000,
  multiline = false,
}: {
  label: string;
  value?: string | null;
  onChange: (value: string) => void;
  limit?: number;
  multiline?: boolean;
}) {
  return (
    <TextField
      label={label}
      fullWidth
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      multiline={multiline}
      minRows={multiline ? 2 : undefined}
      inputProps={{ maxLength: limit }}
    />
  );
}

function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value?: number | null;
  onChange: (value: number | null) => void;
  min: number;
  max: number;
}) {
  return (
    <TextField
      label={label}
      fullWidth
      type='number'
      value={value ?? ''}
      inputProps={{ min, max, step: 1 }}
      error={value != null && (!Number.isInteger(value) || value < min || value > max)}
      helperText={
        value != null && (!Number.isInteger(value) || value < min || value > max)
          ? `Ingresa un entero entre ${min} y ${max}.`
          : undefined
      }
      onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
    />
  );
}

function ReportEditor({ initial, reload }: { initial: ReportWorkspace; reload: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const reportDraft = useReportDraft(initial);

  const { workspace, draft, data, setData, dirty, status, error, refreshError, save, refresh, confirmSaved } =
    reportDraft;

  const { setExternalDirty, pauseAutosave } = reportDraft;
  const editor = useRef<HTMLDivElement>(null);
  const tourScroll = useRef<{ root: Element; top: number; left: number }>();

  const onTourRunningChange = useCallback(
    (running: boolean) => {
      pauseAutosave(running);
      const screen = editor.current;

      if (running && screen) {
        const root = getScrollRoot(screen) ?? document.scrollingElement;

        if (root) tourScroll.current = { root, top: root.scrollTop, left: root.scrollLeft };
      } else {
        const previous = tourScroll.current;

        tourScroll.current = undefined;

        if (screen?.isConnected && previous) {
          previous.root.scrollTo({ top: previous.top, left: previous.left, behavior: 'instant' });
        }
      }
    },
    [pauseAutosave],
  );

  const sessionMetadata = useReportSessionMetadata(workspace.academic.sessions);

  const [downloading, setDownloading] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [saveSummary, setSaveSummary] = useState('');
  const [dateValid, setDateValid] = useState(true);
  const saveAllInFlight = useRef(false);

  const [contexts, setContexts] = useState<ReportContext[]>([initial.academic.context]);
  const [contextsError, setContextsError] = useState(false);
  const [contextsLoaded, setContextsLoaded] = useState(false);
  const [contextAttempt, retryContexts] = useState(0);
  const { academic, missingSessionIds, form } = workspace;
  const { context, assistant, careers, students, sessions, grades, activities } = academic;
  const careerId = data.fields.careerId ?? (careers.length === 1 ? careers[0].id : null);
  const career = form.careerOptions.find(({ id }) => id === careerId);
  const teacherName = data.fields.teacherName ?? academic.teachers.join(' / ');
  const base = `/dashboard/enrollments/${context.enrollmentId}`;
  const allDirty = dirty || sessionMetadata.dirty;

  const saveDisabled =
    savingAll || downloading || status === 'conflict' || sessionMetadata.conflicts.length > 0 || !allDirty;

  const saveStatusMessage =
    status === 'conflict'
      ? 'Conflicto de versión. Recarga el borrador para continuar.'
      : sessionMetadata.conflicts.length
        ? 'Conflicto de edición. Recarga el informe para revisar la versión actual.'
        : savingAll
          ? 'Guardando borrador y metadatos de clases…'
          : status === 'error'
            ? 'Error al guardar el borrador. Los cambios siguen aquí; puedes reintentar.'
            : Object.keys(sessionMetadata.errors).length
              ? 'Algunas modificaciones no se pudieron guardar. Revisa las sesiones indicadas.'
              : sessionMetadata.dirty || dirty
                ? 'Cambios sin guardar.'
                : saveSummary || (draft ? 'Todos los cambios están guardados.' : 'Sin cambios que guardar.');

  useEffect(() => {
    setExternalDirty(sessionMetadata.dirty);
  }, [setExternalDirty, sessionMetadata.dirty]);

  useEffect(() => {
    let active = true;

    getReportContexts().then(
      (available) => {
        if (active) {
          setContexts(available);
          setContextsError(false);
          setContextsLoaded(true);
        }
      },
      () => {
        if (active) {
          setContextsError(true);
          setContextsLoaded(false);
        }
      },
    );

    return () => {
      active = false;
    };
  }, [contextAttempt]);

  function edit<K extends keyof ReportFields>(key: K, value: ReportFields[K]) {
    if (downloading) return;
    setData((current) => ({ ...current, fields: { ...current.fields, [key]: value } }));
  }

  async function saveAll(): Promise<boolean> {
    if (saveAllInFlight.current || status === 'conflict' || sessionMetadata.conflicts.length) return false;
    saveAllInFlight.current = true;
    setSavingAll(true);
    setSaveSummary('');

    try {
      if (!(await save())) return false;

      if (!(await sessionMetadata.save())) {
        setSaveSummary('Algunas modificaciones no se pudieron guardar. Los cambios pendientes siguen aquí.');

        return false;
      }

      if (!(await confirmSaved())) return false;
      setSaveSummary('Todos los cambios están guardados.');

      return true;
    } finally {
      saveAllInFlight.current = false;
      setSavingAll(false);
    }
  }

  async function confirmBeforeDownload() {
    if (!(await saveAll())) return null;

    return confirmSaved();
  }

  function editClass(id: number, changes: ReportClassFields) {
    if (downloading) return;
    setData((current) => ({
      ...current,
      classes: { ...current.classes, [id]: { ...current.classes[id], ...changes } },
    }));
  }

  function removeClass(id: number) {
    if (downloading) return;
    setData((current) => {
      const classes = { ...current.classes };

      delete classes[id];

      return { ...current, classes };
    });
  }

  function textField(
    key: Exclude<
      keyof ReportFields,
      'careerId' | 'plannedClasses' | 'schedules' | 'communicationMedia' | 'learningPlatforms'
    >,
    label: string,
    limit?: number,
    multiline = true,
  ) {
    return (
      <TextInput
        label={label}
        value={data.fields[key]}
        limit={limit}
        multiline={multiline}
        onChange={(value) => edit(key, value)}
      />
    );
  }

  return (
    <Stack ref={editor} spacing={3} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Typography component='h1' variant='h4' data-tour='assistant-reports-heading'>
        Preparación del informe semestral
      </Typography>
      {contextsLoaded &&
        !contextsError &&
        contexts.some((item) => item.enrollmentId === context.enrollmentId && item.contextKey === context.contextKey) &&
        !error &&
        !refreshError &&
        !Object.keys(sessionMetadata.errors).length &&
        !savingAll &&
        !downloading &&
        status !== 'saving' && <TourLauncher id='assistant-reports' onRunningChange={onTourRunningChange} />}
      <TextField
        data-tour='assistant-reports-context'
        select
        fullWidth
        label='Materia, grupo y semestre'
        value={context.enrollmentId}
        disabled={status === 'saving' || savingAll || downloading}
        onChange={(event) => {
          if (!allDirty || window.confirm('Hay cambios sin guardar. ¿Quieres cambiar de materia?')) {
            router.push(`/dashboard/enrollments/${Number(event.target.value)}/reports`);
          }
        }}
      >
        {contexts.map((item) => (
          <MenuItem key={item.enrollmentId} value={item.enrollmentId} sx={{ whiteSpace: 'normal' }}>
            {item.subject} ({item.code}) · Grupo {item.group} · {item.period}/{item.year}
          </MenuItem>
        ))}
      </TextField>
      {contextsError && (
        <Alert
          severity='warning'
          action={<Button onClick={() => retryContexts((value) => value + 1)}>Reintentar</Button>}
        >
          No se pudo cargar la lista de materias autorizadas.
        </Alert>
      )}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
        <Chip label={draft ? 'Borrador guardado' : 'Sin borrador guardado'} />
        {draft && (
          <Typography variant='body2'>
            Última modificación {new Date(draft.updatedAt).toLocaleString('es-BO', { timeZone: 'America/La_Paz' })}
          </Typography>
        )}
      </Stack>
      {error && <Alert severity={status === 'conflict' ? 'warning' : 'error'}>{error}</Alert>}
      {Object.entries(sessionMetadata.errors).map(([id, message]) => (
        <Alert severity='error' key={id}>
          Sesión {id}: {message}
          {sessionMetadata.conflicts.includes(Number(id)) && (
            <Button
              color='inherit'
              onClick={() => {
                if (window.confirm('Recargar descartará los cambios locales pendientes. ¿Continuar?')) reload();
              }}
            >
              Recargar informe
            </Button>
          )}
        </Alert>
      ))}
      {status === 'conflict' && (
        <Button
          sx={{ alignSelf: 'flex-start' }}
          onClick={() => {
            if (!dirty || window.confirm('¿Descartar los cambios locales y cargar la versión guardada?')) reload();
          }}
        >
          Recargar versión guardada
        </Button>
      )}
      {refreshError && (
        <Alert
          severity='warning'
          action={
            draft && (
              <Button disabled={status === 'saving'} onClick={() => void refresh(draft)}>
                Actualizar revisión
              </Button>
            )
          }
        >
          No se pudo actualizar la revisión del borrador guardado.
        </Alert>
      )}
      <SectionNavigation
        label='Secciones del informe'
        tourControlsTarget='assistant-reports-sections'
        items={sections}
        responsive
        heading={(active) => (
          <Stack spacing={0.5} sx={{ px: { xs: 1.5, sm: 2 }, pt: 1, pb: 0.5 }}>
            <Stack direction='row' alignItems='center' gap={2}>
              <Button
                type='button'
                variant='contained'
                color='primary'
                sx={{ flexShrink: 0 }}
                disabled={saveDisabled}
                onClick={() => void saveAll()}
                data-tour='assistant-reports-save'
              >
                {savingAll ? 'Guardando…' : 'Guardar'}
              </Button>
              <Typography component='span' variant='h5' data-report-section-title sx={{ minWidth: 0 }}>
                {active?.label}
              </Typography>
            </Stack>
            <Typography role='status' aria-live='polite' variant='caption'>
              {saveStatusMessage}
            </Typography>
          </Stack>
        )}
      />

      <Section index={0}>
        <Typography>
          {context.subject} ({context.code}) · Grupo {context.group} · {context.period}/{context.year}
        </Typography>
        <Typography>
          Auxiliar {assistant.name || 'No disponible'} · CI {assistant.ci || 'No disponible'} · RU{' '}
          {assistant.ru || 'No disponible'}
        </Typography>
        {(!assistant.name || !assistant.ci || !assistant.ru || !careers.length) && (
          <Alert severity='warning'>Hay datos académicos que requieren revisión en sus módulos de origen.</Alert>
        )}
        <TextField
          select
          fullWidth
          label='Carrera de presentación'
          value={careerId ?? ''}
          disabled={downloading}
          onChange={(event) => edit('careerId', event.target.value ? Number(event.target.value) : null)}
        >
          <MenuItem value=''>Sin seleccionar</MenuItem>
          {careerId !== null && !career && (
            <MenuItem value={careerId} disabled>
              Carrera no disponible
            </MenuItem>
          )}
          {form.careerOptions.map(({ id, name }) => (
            <MenuItem key={id} value={id}>
              {name}
            </MenuItem>
          ))}
        </TextField>
        {careerId !== null && !career && (
          <Alert severity='warning'>
            La carrera guardada ya no está disponible. Selecciona una carrera para corregirla.
          </Alert>
        )}
        <TextField
          fullWidth
          label='Nombre del docente'
          data-tour='assistant-reports-fields'
          value={teacherName}
          disabled={downloading}
          inputProps={{ maxLength: 250 }}
          onChange={(event) => edit('teacherName', event.target.value)}
        />
        <DateField
          label='Fecha de presentación o entrega'
          disabled={downloading}
          onValidityChange={setDateValid}
          value={data.fields.deliveryDate ?? ''}
          onChange={(value) => edit('deliveryDate', value || null)}
          fullWidth
        />
        {textField('recipient', 'Destinatario de la carta', 250, false)}
        {textField('recipientTitle', 'Cargo del destinatario de la carta', 250, false)}
        {academic.presentationRecipient && !data.fields.recipient?.trim() && !data.fields.recipientTitle?.trim() && (
          <Typography variant='body2'>
            Destinatario del catálogo académico {academic.presentationRecipient.name} ·{' '}
            {academic.presentationRecipient.title}. Completa ambos campos para usar otro destinatario.
          </Typography>
        )}
      </Section>

      <Section index={1}>
        <NumberInput
          label='Número de clases planificadas'
          value={data.fields.plannedClasses === undefined ? form.plannedClasses : data.fields.plannedClasses}
          min={0}
          max={10000}
          onChange={(value) => edit('plannedClasses', value)}
        />
        {textField('planningNotes', 'Observaciones sobre el cumplimiento de la planificación')}
        <ReportScheduleEditor
          rows={data.fields.schedules ?? []}
          form={form}
          onChange={(rows) => edit('schedules', rows)}
          disabled={downloading}
        />
      </Section>

      <Section index={2}>
        {sessions === null ? (
          <Alert severity='info'>Las sesiones no están disponibles con tus permisos actuales.</Alert>
        ) : (
          <Typography data-tour='assistant-reports-classes'>{sessions.length} sesiones registradas</Typography>
        )}
        {sessions?.map((session) => {
          const local = data.classes[session.id];
          const sessionTopic = sessionMetadata.values[session.id]?.topic ?? session.topic ?? '';
          const title = `${session.date} · ${sessionTopic.trim() || 'Sin tema'}`;

          return (
            <Box
              component='fieldset'
              key={session.id}
              sx={{ minWidth: 0, border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}
            >
              <Typography component='legend'>{title}</Typography>
              <Stack spacing={2}>
                <Typography variant='body2'>
                  {modes[session.mode] ?? session.mode} ·{' '}
                  {session.state ? (sessionStates[session.state] ?? session.state) : 'Registro manual'}
                </Typography>
                <Typography variant='body2'>
                  {session.recordCount} registros · {session.present} presentes · {session.excused} con permiso
                </Typography>
                <Typography variant='body2'>Duración del informe 135 minutos</Typography>
                {hasPermission(user, 'attendance.session.update') ? (
                  <ReportSessionMetadataEditor
                    topic={sessionMetadata.values[session.id]?.topic ?? session.topic ?? ''}
                    activity={sessionMetadata.values[session.id]?.activity ?? session.activity ?? ''}
                    disabled={downloading || savingAll || sessionMetadata.conflicts.includes(session.id)}
                    onChange={(field, value) => sessionMetadata.edit(session.id, field, value)}
                  />
                ) : (
                  <Typography variant='body2'>
                    Tema: {session.topic?.trim() || 'Sin tema'} · Actividad:{' '}
                    {session.activity?.trim() || 'Sin actividad'}
                  </Typography>
                )}
                <FormControlLabel
                  label='Cuenta para la asistencia'
                  control={
                    <Checkbox
                      checked={session.isComputable && (local?.counted ?? session.recordCount > 0)}
                      disabled={!session.isComputable || downloading}
                      onChange={(event) => editClass(session.id, { counted: event.target.checked })}
                    />
                  }
                />
              </Stack>
            </Box>
          );
        })}
        {missingSessionIds
          .filter((id) => data.classes[id])
          .map((id) => (
            <Alert
              severity='warning'
              key={id}
              action={
                <Button color='inherit' onClick={() => removeClass(id)}>
                  Quitar datos
                </Button>
              }
            >
              La sesión {id} ya no está disponible. La selección de asistencia sigue guardada.
            </Alert>
          ))}
      </Section>

      <Section index={3}>
        <ReportContactLinkList
          title='Medios de comunicación'
          addLabel='Agregar medio de comunicación'
          nameLabel='Nombre del medio de comunicación'
          urlLabel='Enlace del medio de comunicación'
          namePlaceholder='Ej.: WhatsApp'
          urlPlaceholder='https://...'
          entries={data.fields.communicationMedia ?? []}
          disabled={downloading || savingAll}
          onChange={(entries) => edit('communicationMedia', entries)}
        />
        {form.legacyLinkReview?.communication && (
          <Alert severity='warning'>
            No se pudo separar automáticamente este dato anterior. Revísalo y vuelve a agregarlo: “
            {form.legacyLinkReview.communication}”
          </Alert>
        )}
        <ReportContactLinkList
          title='Plataformas de aprendizaje'
          addLabel='Agregar plataforma de aprendizaje'
          nameLabel='Nombre de la plataforma de aprendizaje'
          urlLabel='Enlace de la plataforma de aprendizaje'
          namePlaceholder='Ej.: Moodle'
          urlPlaceholder='https://...'
          entries={data.fields.learningPlatforms ?? []}
          disabled={downloading || savingAll}
          onChange={(entries) => edit('learningPlatforms', entries)}
        />
        {form.legacyLinkReview?.platform && (
          <Alert severity='warning'>
            No se pudo separar automáticamente este dato anterior. Revísalo y vuelve a agregarlo: “
            {form.legacyLinkReview.platform}”
          </Alert>
        )}
        {[0, 1].map((index) => (
          <TextField
            key={index}
            fullWidth
            disabled={downloading}
            label={`Ambiente del horario ${index + 1}`}
            value={data.fields.schedules?.[index]?.room ?? ''}
            inputProps={{ maxLength: 250 }}
            onChange={(event) => {
              const schedules = data.fields.schedules ?? [];
              const rows = [schedules[0] ?? {}, schedules[1] ?? {}];

              edit(
                'schedules',
                rows.map((row, position) => (position === index ? { ...row, room: event.target.value } : row)),
              );
            }}
          />
        ))}
        {textField('suspensions', 'Aclaración sobre suspensiones (opcional)')}
      </Section>

      <Section index={4}>
        <Typography>{students.length} estudiantes matriculados</Typography>
        {grades?.scheme ? (
          <>
            <Typography>
              {grades.scheme.details.map(({ name, percentage }) => `${name} (${percentage} %)`).join(', ')}
            </Typography>
            <Typography>
              {activities.length} actividades evaluativas ·{' '}
              {grades.students.filter(({ totalRaw }) => totalRaw !== null).length} estudiantes con resultado completo
            </Typography>
          </>
        ) : (
          <Typography>Evaluación del auxiliar no disponible.</Typography>
        )}
        {sessions && (
          <Typography>
            {sessions.filter(({ isComputable }) => isComputable).length} sesiones computables según la política
            académica
          </Typography>
        )}
        <Typography>Promedio institucional de asistencia pendiente de definición.</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {grades && (
            <Button component={Link} href={`${base}/grades`}>
              Ir a calificaciones
            </Button>
          )}
          {hasPermission(user, 'attendance.session.get-by-enrollment') && (
            <Button component={Link} href={`${base}/attendance`}>
              Ir a asistencias
            </Button>
          )}
          <Button component={Link} href={base}>
            Ir a la matrícula
          </Button>
        </Stack>
      </Section>

      <Section index={5}>
        <ReportPresentationDocuments
          academic={academic}
          presentation={{ careerName: career?.name, teacherName }}
          dateValid={dateValid}
          scheduleValid={
            data.fields.schedules?.length === 2 &&
            !form.scheduleConflict &&
            !form.scheduleReview.needsReview.length &&
            !form.scheduleReview.extraSchedules &&
            data.fields.schedules.every(({ day, start, end }) => day && start && end)
          }
          fields={data.fields}
          conflict={status === 'conflict'}
          confirmSaved={confirmBeforeDownload}
          onBusy={setDownloading}
        />
        {(dirty || status === 'saving' || refreshError) && (
          <Typography variant='body2'>
            La revisión se actualiza al confirmar el guardado y consultar el borrador.
          </Typography>
        )}
        <ReportRequiredWarnings
          workspace={workspace}
          document='dsa'
          title='Información necesaria para el Informe DSA'
        />
        <ReportRequiredWarnings
          workspace={workspace}
          document='final'
          title='Información necesaria para el Informe Final'
        />
      </Section>
    </Stack>
  );
}

export function ReportPage({ id }: { id: number }) {
  if (!Number.isInteger(id) || id <= 0) return <Alert severity='error'>La asignación indicada no es válida.</Alert>;

  return <ReportWorkspacePage key={id} id={id} />;
}

function ReportWorkspacePage({ id }: { id: number }) {
  const [workspace, setWorkspace] = useState<ReportWorkspace>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);

  function reload() {
    setWorkspace(undefined);
    setError(false);
    retry((value) => value + 1);
  }

  useEffect(() => {
    let active = true;

    getReportWorkspace(id).then(
      (value) => {
        if (active) setWorkspace(value);
      },
      () => {
        if (active) setError(true);
      },
    );

    return () => {
      active = false;
    };
  }, [id, attempt]);

  if (error)
    return (
      <Alert severity='error' action={<Button onClick={reload}>Reintentar</Button>}>
        No se pudo abrir el informe de esta asignación.
      </Alert>
    );
  if (!workspace) return <Skeleton aria-label='Cargando informe' variant='rounded' height={240} />;

  return <ReportEditor initial={workspace} reload={reload} />;
}
