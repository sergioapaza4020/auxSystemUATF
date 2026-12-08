import type { ReportDraftData } from 'src/entities/reports/academic-report-draft.entity';
import type { ReportContextService } from './report-context.service';
import { reportSchedulesComplete } from '@common/utils/report-schedule';
import { assistantGradeItemLabel } from '@repo/grade-calculations/assistant-grade-items';

type Academic = Awaited<ReturnType<ReportContextService['read']>>;
type Status = 'complete' | 'optional' | 'missing' | 'unavailable';

export function reportClassHasEvidence(
  session: { isComputable: boolean; recordCount: number },
  counted?: boolean | null,
) {
  return session.isComputable && (session.recordCount > 0 || counted === true);
}

const hasText = (value?: string | null) => !!value?.trim();
const hasLinks = (
  links: { name: string; url: string }[] | null | undefined,
  legacy?: string | null,
) => (links == null ? hasText(legacy) : links.length > 0);

export function resolvePresentationRecipient(
  fields: ReportDraftData['fields'] | undefined,
  configured: Academic['presentationRecipient'],
) {
  if (hasText(fields?.recipient) || hasText(fields?.recipientTitle))
    return { name: fields?.recipient ?? null, title: fields?.recipientTitle ?? null };
  return { name: configured?.name ?? null, title: configured?.title ?? null };
}

function check(
  label: string,
  value: unknown,
  absent: Exclude<Status, 'complete'> = 'missing',
): { label: string; status: Status } {
  return { label, status: value ? 'complete' : absent };
}

export function prepareReportDocuments(
  academic: Academic,
  draft: ReportDraftData,
  presentation: { careerName?: string; teacherName: string; scheduleNeedsReview?: boolean },
) {
  const { fields, classes } = draft;
  const qualifying = academic.sessions?.filter(
    (session) =>
      classes[session.id]?.counted !== false &&
      reportClassHasEvidence(session, classes[session.id]?.counted),
  );
  const reportClasses = academic.sessions?.filter((session) =>
    reportClassHasEvidence(session, classes[session.id]?.counted),
  );
  const gradesAvailable =
    academic.grades?.scheme &&
    academic.students.length > 0 &&
    academic.grades.students.every(({ totalRaw }) => totalRaw !== null);
  const identity = [
    check(
      'Materia, sigla y grupo',
      academic.context.subject && academic.context.code && academic.context.group != null,
      'unavailable',
    ),
    check('Semestre y gestión', academic.context.period && academic.context.year, 'unavailable'),
    check('Auxiliar', hasText(academic.assistant.name), 'unavailable'),
  ];
  const delivery = check('Fecha de entrega', fields.deliveryDate);
  const recipient = resolvePresentationRecipient(fields, academic.presentationRecipient);
  const sessions = check('Clases con registro computable', qualifying?.length, 'unavailable');
  const grades = check('Resultados de la evaluación del auxiliar', gradesAvailable, 'unavailable');
  const practiceCriterion = academic.grades?.scheme?.details.find(
    ({ name }) => assistantGradeItemLabel(name) === 'Prácticas',
  );
  const practiceActivities = practiceCriterion
    ? academic.activities.filter(
        ({ criterionId }) => criterionId === practiceCriterion.idGradeSchemeDetail,
      )
    : null;
  const practiceScoresComplete = practiceCriterion
    ? academic.grades?.students.every((student) =>
        student.details.some(
          (detail) =>
            detail.idGradeSchemeDetail === practiceCriterion.idGradeSchemeDetail &&
            detail.weightedScore !== null,
        ),
      )
    : false;
  const finalScoresComplete =
    academic.grades?.students.length &&
    academic.grades.students.every(({ assistantContribution }) => assistantContribution !== null);
  const documents = {
    label: [
      ...identity,
      check('Carrera de presentación', hasText(presentation.careerName), 'unavailable'),
      check('Docente', hasText(presentation.teacherName)),
    ],
    letter: [
      ...identity,
      delivery,
      check('Destinatario', hasText(recipient.name)),
      check('Cargo y unidad del destinatario', hasText(recipient.title)),
      check('CI', hasText(academic.assistant.ci), 'unavailable'),
      check('RU', hasText(academic.assistant.ru), 'unavailable'),
    ],
    dsa: [
      ...identity,
      sessions,
      check('Docente', hasText(presentation.teacherName)),
      check('Carrera de presentación', hasText(presentation.careerName), 'unavailable'),
      check('Clases planificadas para calcular el cumplimiento', (fields.plannedClasses ?? 0) > 0),
      check(
        practiceActivities === null
          ? 'Prácticas emitidas: el sistema no tiene un criterio clasificado como Prácticas'
          : `Prácticas emitidas clasificadas: ${practiceActivities.length}`,
        practiceActivities !== null,
        'unavailable',
      ),
      practiceCriterion?.percentage === 0
        ? check('Nota ponderada de prácticas (sin aporte al promedio)', false, 'optional')
        : check('Nota ponderada de prácticas', practiceScoresComplete, 'unavailable'),
      check('Nota final de auxiliatura', finalScoresComplete, 'unavailable'),
      check(
        'Promedio institucional de asistencia',
        academic.attendanceAverage !== null,
        'unavailable',
      ),
      grades,
      check(
        'Temas de las clases',
        qualifying?.length && qualifying.every(({ topic }) => hasText(topic)),
        'optional',
      ),
    ],
    final: [
      ...identity,
      sessions,
      grades,
      check('Carrera de presentación', hasText(presentation.careerName), 'unavailable'),
      check('Docente', hasText(presentation.teacherName)),
      check(
        'Horarios',
        !presentation.scheduleNeedsReview && reportSchedulesComplete(fields.schedules ?? undefined),
      ),
      check(
        'Medios de comunicación',
        hasLinks(fields.communicationMedia, fields.communication),
        'optional',
      ),
      check(
        'Plataforma de aprendizaje',
        hasLinks(fields.learningPlatforms, fields.platform),
        'optional',
      ),
      check(
        'Detalle de asistencia disponible',
        academic.sessions !== null && academic.students.length > 0,
        'unavailable',
      ),
      check(
        'Temas de las clases',
        reportClasses?.length && reportClasses.every(({ topic }) => hasText(topic)),
        'optional',
      ),
      check(
        'Actividades desarrolladas',
        reportClasses?.length && reportClasses.every(({ activity }) => hasText(activity)),
        'optional',
      ),
      check(
        'Prácticas clasificadas para el anexo 3',
        academic.grades?.scheme?.details.some(
          ({ name }) => assistantGradeItemLabel(name) === 'Prácticas',
        ),
        'unavailable',
      ),
      check(
        'Ambientes para los horarios',
        (fields.schedules ?? []).length === 2 &&
          (fields.schedules ?? []).every(({ room }) => hasText(room)),
        'optional',
      ),
      check('Anexo 1: enunciados para completar en Word', false, 'unavailable'),
      check('Anexo 2: solucionarios para completar en Word', false, 'unavailable'),
      check(
        'Revisar afirmaciones institucionales narrativas de la plantilla',
        false,
        'unavailable',
      ),
    ],
  };
  return Object.entries(documents).map(([type, checks]) => ({
    type,
    ready: checks.every(({ status }) => status === 'complete' || status === 'optional'),
    checks,
  }));
}
