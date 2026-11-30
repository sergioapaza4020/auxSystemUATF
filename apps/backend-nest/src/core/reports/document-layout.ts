import type { DocumentGrades, ReportDocument, TemplateIssue } from './document-contract';
import { DocumentTemplateError } from './document-contract';
import { assistantGradeItemLabel } from '@repo/grade-calculations/assistant-grade-items';
import {
  editXml,
  escapeXml,
  paragraphText,
  replaceText,
  setParagraph,
  textGroups,
  word,
  type XmlEdit,
  type XmlElement,
} from './docx-xml';

type Cell = string;
const MAX_ROWS = 5000;
const MAX_COLUMNS = 100;
const MAX_CELLS = 25000;
const ANNEX_BLOCK_SIZE = 8;
const decimal = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 2 });
const longDate = new Intl.DateTimeFormat('es-BO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatDocumentDate(value: string, long = false) {
  const date = new Date(value + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  )
    throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: 'fecha ISO' }]);
  return long ? longDate.format(date).replace(',', '') : value.split('-').reverse().join('/');
}

export function formatDocumentNumber(value: number) {
  if (!Number.isFinite(value))
    throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: 'número' }]);
  return decimal.format(value);
}

export const pendingScore = (value: number | null) =>
  value === null ? 'Pendiente' : formatDocumentNumber(value);

export function scoreOnHundred(weightedScore: number | null, maximumScore: number) {
  if (
    weightedScore === null ||
    !Number.isFinite(weightedScore) ||
    !Number.isFinite(maximumScore) ||
    maximumScore <= 0
  )
    return null;

  return (weightedScore / maximumScore) * 100;
}

function validMaximum(maximumScore: number) {
  return Number.isFinite(maximumScore) && maximumScore > 0;
}

function invalidScaleNotice(issues: TemplateIssue[], location: string) {
  if (!issues.some((issue) => issue.kind === 'INVALID_SCALE' && issue.location === location))
    issues.push({ kind: 'INVALID_SCALE', location });
}

function normalizedScoreCell(
  weightedScore: number | null,
  maximumScore: number,
  issues: TemplateIssue[],
  location: string,
) {
  if (weightedScore === null) return 'Pendiente';
  const normalized = scoreOnHundred(weightedScore, maximumScore);
  if (normalized === null) {
    invalidScaleNotice(issues, location);
    return 'Escala inválida';
  }
  return formatDocumentNumber(normalized);
}

function criterionMaximumLabel(name: string, maximumScore: number, issues: TemplateIssue[]) {
  if (!validMaximum(maximumScore)) {
    invalidScaleNotice(issues, `Puntaje máximo del criterio ${name}`);
    return `${name} PONDERADO (máximo inválido)`;
  }
  return `${name} PONDERADO (${formatDocumentNumber(maximumScore)} PTS.)`;
}

export function scalarValues(data: ReportDocument, issues: TemplateIssue[]) {
  const values = new Map<string, string>();
  function put(token: string, value: string | number | null) {
    if (value == null || (typeof value === 'string' && !value.trim())) {
      issues.push({ kind: 'MISSING_REQUIRED', location: token });
    } else values.set(token, typeof value === 'number' ? formatDocumentNumber(value) : value);
  }
  const identity = data.identity;
  put('[NOMBRE MATERIA]', identity.subject);
  put('[SIGLA MATERIA]', identity.code);
  put('[NOMBRE Y APELLIDOS DEL AUXILIAR]', identity.assistant);
  if (data.type !== 'dsa') {
    put('[NUMERO GRUPO]', identity.group);
    put('[NUMERO DE GESTION]', identity.period);
    put('[AÑO]', identity.year?.toString() ?? null);
  }
  if (data.type !== 'letter')
    put(
      '[NOMBRE DOCENTE]',
      data.type === 'label' || data.type === 'dsa'
        ? (identity.teacher?.trim().replace(/^Ing\.\s*/i, '') ?? null)
        : identity.teacher,
    );
  if (data.type === 'letter') {
    put('[CI]', data.ci);
    put('[RU]', data.ru);
    put(
      '[SEMESTRE]',
      identity.period && identity.year !== null ? `${identity.period}/${identity.year}` : null,
    );
    put('[FECHA DE REALIZACION]', data.deliveryDate && formatDocumentDate(data.deliveryDate, true));
  }
  if (data.type === 'dsa') {
    put('[NUMERO ESTUDIANTES PROGRAMADOS]', data.studentCount);
    put('[PROMEDIO ASISTENCIAS]', data.attendanceAverage);
    put('[NUMERO CLASES]', data.classes.length);
    put(
      '[NUMERO CLASES ENTRE 40]',
      data.plannedClasses && data.plannedClasses > 0
        ? formatDocumentNumber((100 * data.classes.length) / data.plannedClasses) + '%'
        : null,
    );
  }
  return values;
}

function one(nodes: XmlElement[], description: string) {
  if (nodes.length !== 1)
    throw new DocumentTemplateError([{ kind: 'INVALID_TEMPLATE', location: description }]);
  return nodes[0];
}

function boundRows(size: number) {
  if (size > MAX_ROWS)
    throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: 'límite de filas' }]);
}

function grid(headers: Cell[], rows: Cell[][]) {
  if (headers.length > MAX_COLUMNS || rows.length * headers.length > MAX_CELLS)
    throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: 'límite de celdas' }]);
  boundRows(rows.length);
  const cell = (text: string, header: boolean) => {
    const lines = text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
      .join('<w:br/>');
    return `<w:tc><w:p><w:pPr><w:jc w:val="${header ? 'center' : 'left'}"/></w:pPr><w:r>${header ? '<w:rPr><w:b/></w:rPr>' : ''}${lines}</w:r></w:p></w:tc>`;
  };
  const row = (cells: string[], header = false) =>
    `<w:tr><w:trPr><w:cantSplit/>${header ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map((text) => cell(text, header)).join('')}</w:tr>`;
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((edge) => `<w:${edge} w:val="single" w:sz="4"/>`)
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(headers.length)}</w:tblGrid>${row(headers, true)}${rows.map((cells) => row(cells)).join('')}</w:tbl>`;
}

export function gradesGrid(grades: DocumentGrades, issues: TemplateIssue[] = []) {
  const headers = [
    'Estudiante',
    ...grades.criteria.flatMap(({ name, maximumScore }) => [
      criterionMaximumLabel(name, maximumScore, issues),
      `${name} (100 PTS.)`,
    ]),
    criterionMaximumLabel('TOTAL AUXILIATURA', grades.assistantPercentage, issues),
    'TOTAL AUXILIATURA (100 PTS.)',
  ];
  const rows = grades.students.map((student) => {
    const scores = new Map(student.criteria.map(({ id, weightedScore }) => [id, weightedScore]));
    return [
      student.name,
      ...grades.criteria.flatMap(({ id, name, maximumScore }) => {
        const weighted = scores.get(id) ?? null;
        return [
          pendingScore(weighted),
          normalizedScoreCell(weighted, maximumScore, issues, `Escala del criterio ${name}`),
        ];
      }),
      pendingScore(student.final),
      normalizedScoreCell(
        student.final,
        grades.assistantPercentage,
        issues,
        'Escala total de la auxiliatura',
      ),
    ];
  });
  return grid(headers, rows);
}

interface AnnexColumn {
  label: string;
  width: number;
}

function annexGrid(columns: AnnexColumn[], rows: string[][]) {
  if (
    columns.length > MAX_COLUMNS ||
    rows.length * columns.length > MAX_CELLS ||
    rows.some((row) => row.length !== columns.length)
  )
    throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: 'límite de celdas' }]);
  boundRows(rows.length);
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((edge) => `<w:${edge} w:val="single" w:sz="4" w:color="000000"/>`)
    .join('');
  const cell = (text: string, column: AnnexColumn, header: boolean) => {
    const content = text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
      .join('<w:br/>');
    const symbolColor =
      text === '✓' ? '008000' : text === '✗' ? 'C00000' : text === 'P' ? '0070C0' : null;
    const runStyle = header
      ? '<w:rPr><w:b/><w:sz w:val="16"/></w:rPr>'
      : `<w:rPr><w:sz w:val="16"/>${symbolColor ? `<w:color w:val="${symbolColor}"/>` : ''}</w:rPr>`;
    return `<w:tc><w:tcPr><w:tcW w:w="${column.width}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r>${runStyle}${content}</w:r></w:p></w:tc>`;
  };
  const row = (values: string[], header = false) =>
    `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="260" w:hRule="atLeast"/>${header ? '<w:tblHeader/>' : ''}</w:trPr>${values.map((value, index) => cell(value, columns[index], header)).join('')}</w:tr>`;
  const width = columns.reduce((sum, column) => sum + column.width, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="25" w:type="dxa"/><w:right w:w="25" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${columns.map(({ width: cellWidth }) => `<w:gridCol w:w="${cellWidth}"/>`).join('')}</w:tblGrid>${row(
    columns.map(({ label }) => label),
    true,
  )}${rows.map((values) => row(values)).join('')}</w:tbl>`;
}

function practiceTables(data: Extract<ReportDocument, { type: 'final' }>, issues: TemplateIssue[]) {
  const practices = data.practices;
  if (!practices || !practices.activities.length || !practices.students.length || !data.grades)
    return '';
  const activities = practices.activities
    .map((activity, index) => ({ ...activity, index }))
    .sort(
      (left, right) =>
        (left.date ?? '').localeCompare(right.date ?? '') || left.activityId - right.activityId,
    );
  const criterion = data.grades.criteria.find(
    ({ name }) => assistantGradeItemLabel(name) === 'Prácticas',
  );
  const result: string[] = [];
  for (let start = 0; start < activities.length; start += ANNEX_BLOCK_SIZE) {
    const block = activities.slice(start, start + ANNEX_BLOCK_SIZE);
    const columns: AnnexColumn[] = [
      { label: 'Nro.', width: 500 },
      { label: 'C.I.', width: 950 },
      { label: 'R.U.', width: 750 },
      ...block.map((activity) => ({
        label: `${activity.activity}\n${activity.date ? `Entrega: ${formatDocumentDate(activity.date)}` : 'Fecha no registrada'}`,
        width: 950,
      })),
      ...(criterion
        ? [
            {
              label: criterionMaximumLabel('PRÁCTICAS', criterion.maximumScore, issues),
              width: 1000,
            },
            { label: 'PRÁCTICAS (100 PTS.)', width: 950 },
          ]
        : [{ label: 'PRÁCTICAS (100 PTS.)', width: 950 }]),
    ];
    const rows = practices.students.map((student, index) => {
      return [
        String(index + 1),
        student.ci?.trim() || '—',
        student.ru?.trim() || '—',
        ...block.map((activity) => formatDocumentNumber(student.scores[activity.index] ?? 0)),
        ...(criterion
          ? [
              pendingScore(student.weightedScore),
              normalizedScoreCell(
                student.weightedScore,
                criterion.maximumScore,
                issues,
                'Escala del criterio Prácticas',
              ),
            ]
          : [student.percentage == null ? 'Pendiente' : formatDocumentNumber(student.percentage)]),
      ];
    });
    result.push(annexGrid(columns, rows));
  }
  return result.join('');
}

function attendanceTable(
  data: Extract<ReportDocument, { type: 'final' }>,
  issues: TemplateIssue[],
) {
  const attendance = data.attendance;
  if (!attendance?.sessions.length || !attendance.students.length) return '';
  const sessions = attendance.sessions
    .map((session, index) => ({ ...session, index }))
    .sort((left, right) => left.date.localeCompare(right.date) || left.sessionId - right.sessionId);
  const occurrenceBySession = new Map<number, number>();
  const dateOccurrences = new Map<string, number>();
  sessions.forEach((session) => {
    const next = (dateOccurrences.get(session.date) ?? 0) + 1;
    dateOccurrences.set(session.date, next);
    occurrenceBySession.set(session.sessionId, next);
  });
  const criterion = data.grades?.criteria.find(({ name }) =>
    ['Asistencia', 'Asistencias'].includes(assistantGradeItemLabel(name) ?? ''),
  );
  const result: string[] = [];
  for (let start = 0; start < sessions.length; start += ANNEX_BLOCK_SIZE) {
    const block = sessions.slice(start, start + ANNEX_BLOCK_SIZE);
    const columns: AnnexColumn[] = [
      { label: 'Nro.', width: 550 },
      { label: 'C.I.', width: 1050 },
      { label: 'R.U.', width: 850 },
      ...block.map((session) => {
        const date = formatDocumentDate(session.date);
        const duplicateDate = sessions.filter((item) => item.date === session.date).length > 1;
        return {
          label: `${date}${duplicateDate ? `\nSesión ${occurrenceBySession.get(session.sessionId)}` : ''}${session.counted ? '' : '\nNo computa'}`,
          width: 600,
        };
      }),
      {
        label: criterion
          ? criterionMaximumLabel('ASISTENCIAS', criterion.maximumScore, issues)
          : 'ASISTENCIAS PONDERADO (máximo no configurado)',
        width: 1200,
      },
      { label: 'ASISTENCIAS (100 PTS.)', width: 1100 },
    ];
    const rows = attendance.students.map((student, index) => {
      return [
        String(index + 1),
        student.ci?.trim() || '—',
        student.ru?.trim() || '—',
        ...block.map((session) => {
          const status = student.statuses[session.index];
          return status === 'PRESENT'
            ? '✓'
            : status === 'ABSENT'
              ? '✗'
              : status === 'EXCUSED'
                ? 'P'
                : '—';
        }),
        criterion ? pendingScore(student.weightedScore) : 'Pendiente',
        criterion
          ? normalizedScoreCell(
              student.weightedScore,
              criterion.maximumScore,
              issues,
              'Escala del criterio Asistencia',
            )
          : student.percentage == null
            ? 'Pendiente'
            : formatDocumentNumber(student.percentage),
      ];
    });
    result.push(annexGrid(columns, rows));
  }
  result.push(
    '<w:p><w:pPr><w:spacing w:before="80" w:after="80"/></w:pPr><w:r><w:t>✓ Presente  ·  ✗ Ausente  ·  P Permiso  ·  — Sin registro</w:t></w:r></w:p>',
  );
  if (!criterion) invalidScaleNotice(issues, 'Criterio de Asistencia no configurado');
  return result.join('');
}

export function applyDocumentLayout(
  xml: string,
  nodes: XmlElement[],
  data: ReportDocument,
  issues: TemplateIssue[],
) {
  if (data.type !== 'dsa' && data.type !== 'final') return xml;
  const paragraphs = nodes.filter((node) => word(node, 'p'));
  const byText = (text: string) =>
    one(
      paragraphs.filter((node) => paragraphText(node).trim() === text),
      text,
    );
  const matching = (fragment: string) =>
    one(
      paragraphs.filter((node) => paragraphText(node).includes(fragment)),
      fragment,
    );
  const edits: XmlEdit[] = [];
  const change = (node: XmlElement, text: string) => edits.push(...setParagraph(xml, node, text));
  const block = (first: XmlElement, last: XmlElement, value: string) =>
    edits.push({ start: first.start, end: last.end, value });
  function copyEdits(first: XmlElement, last: XmlElement, replacements: XmlEdit[]) {
    return editXml(
      xml.slice(first.start, last.end),
      replacements.map(({ start, end, value }) => ({
        start: start - first.start,
        end: end - first.start,
        value,
      })),
    ).replace(/\s+w14:(?:paraId|textId)="[^"]*"/g, '');
  }
  function copy(
    first: XmlElement,
    last: XmlElement,
    paragraphsToChange: XmlElement[],
    values: string[],
  ) {
    return copyEdits(
      first,
      last,
      paragraphsToChange.flatMap((node, index) => setParagraph(xml, node, values[index])),
    );
  }
  function copyMarkers(node: XmlElement, values: [string, string][]) {
    const replacements = new Map(values);
    return copyEdits(
      node,
      node,
      textGroups(node).flatMap((group) => replaceText(xml, group, replacements)),
    );
  }
  function requireText(value: string | null, location: string) {
    if (!value?.trim()) issues.push({ kind: 'MISSING_REQUIRED', location });
    return value ?? '';
  }
  if (data.career !== undefined) {
    const name = requireText(data.career, 'Carrera de presentación');
    if (data.type === 'dsa') change(byText('Ingeniería de Sistemas'), name);
    else change(byText('CARRERA INGENIERÍA DE SISTEMAS'), name.toLocaleUpperCase('es'));
  }
  function table(
    anchor: string,
    rows: number | undefined,
    render: () => string,
    mandatory = false,
  ) {
    const paragraph = byText(anchor);
    if (rows) {
      const boundary = nodes.some(
        (node) =>
          node.start > paragraph.start &&
          node.end < paragraph.end &&
          (word(node, 'sectPr') ||
            (word(node, 'br') && node.attributes['w:type']?.value === 'page')),
      );
      if (boundary) {
        // A section ends at its paragraph. Insert the table before that boundary.
        edits.push({ start: paragraph.start, end: paragraph.start, value: render() });
        change(paragraph, '');
      } else block(paragraph, paragraph, render());
    } else {
      const kind =
        rows !== undefined ? 'EMPTY_TABLE' : mandatory ? 'MISSING_REQUIRED' : 'OPTIONAL_EMPTY';
      issues.push({ kind, location: anchor });
      change(paragraph, rows === undefined ? 'Datos no disponibles' : 'Sin registros');
    }
  }
  table(
    '[LISTA FINAL DE CALIFICACIONES DE ESTUDIANTES]',
    data.grades?.students.length,
    () => gradesGrid(data.grades!, issues),
    true,
  );
  boundRows(data.classes.length);
  if (!data.classes.length) issues.push({ kind: 'EMPTY_TABLE', location: 'Clases' });

  if (data.type === 'dsa') {
    const prototype = one(
      nodes.filter(
        (node) =>
          word(node, 'tr') &&
          node.children.some((cell) =>
            cell.children.some((p) => word(p, 'p') && paragraphText(p) === '[FECHA ASISTENCIA]'),
          ),
      ),
      'Fila de clases DSA',
    );
    const cells = prototype.children
      .filter((node) => word(node, 'tc'))
      .map((cell) =>
        one(
          cell.children.filter((p) => word(p, 'p')),
          'Celda DSA',
        ),
      );
    if (cells.length !== 4)
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: 'Columnas de clases DSA' },
      ]);
    block(
      prototype,
      prototype,
      data.classes.length
        ? data.classes
            .map((entry, index) =>
              copy(prototype, prototype, cells, [
                String(index + 1),
                formatDocumentDate(entry.date),
                entry.topic?.trim() || 'Sin tema',
                entry.activity?.trim() || 'Sin actividad',
              ]),
            )
            .join('')
        : copy(prototype, prototype, cells, ['', '', 'Sin clases registradas', '']),
    );
    const header = one(
      nodes.filter(
        (node) =>
          word(node, 'tr') &&
          node.children.some((cell) =>
            cell.children.some((p) => word(p, 'p') && paragraphText(p) === 'N° de clase'),
          ),
      ),
      'Cabecera de clases DSA',
    );
    const props = header.children.find((node) => word(node, 'trPr'));
    if (!props)
      edits.push({
        start: header.contentStart,
        end: header.contentStart,
        value: '<w:trPr><w:tblHeader/></w:trPr>',
      });
    else if (!props.children.some((node) => word(node, 'tblHeader'))) {
      edits.push({ start: props.contentEnd, end: props.contentEnd, value: '<w:tblHeader/>' });
    }
    if (
      data.plannedClasses === null ||
      !Number.isInteger(data.plannedClasses) ||
      data.plannedClasses <= 0
    )
      issues.push({ kind: 'MISSING_REQUIRED', location: 'Clases planificadas positivas' });
    change(byText('40'), String(data.plannedClasses ?? ''));
  } else {
    const criteria = data.grades?.criteria ?? [];
    boundRows(criteria.length);
    if (!criteria.length)
      issues.push({ kind: 'MISSING_REQUIRED', location: 'Criterios de evaluación' });
    const prototypes = paragraphs.filter((node) =>
      /^\[ACTIVIDAD\]\s*:\s*\[PORCENTAJE ACTIVIDAD\]\s*$/.test(paragraphText(node)),
    );
    if (prototypes.length !== 2)
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: 'Prototipos de criterios' },
      ]);
    block(
      prototypes[0],
      prototypes[1],
      criteria
        .map((criterion, i) => {
          const node = prototypes[i % prototypes.length];
          return copyMarkers(node, [
            ['[ACTIVIDAD]', criterion.name],
            ['[PORCENTAJE ACTIVIDAD]', formatDocumentNumber(criterion.percentage) + ' %'],
          ]);
        })
        .join(''),
    );
    const total = criteria.reduce((sum, criterion) => sum + criterion.percentage, 0);
    change(
      one(
        paragraphs.filter((node) => /^TOTAL\s*:\s*100%$/.test(paragraphText(node).trim())),
        'Total de evaluación',
      ),
      `TOTAL: ${formatDocumentNumber(total)} %`,
    );

    const schedule = data.schedules.map(({ day, start, end, room, modality }, index) => ({
      day: requireText(day, `Día del horario ${index + 1}`),
      time: `${requireText(start, `Inicio del horario ${index + 1}`)} – ${requireText(end, `Fin del horario ${index + 1}`)}`,
      room: room?.trim() || 'Ambiente no registrado',
      modality: modality?.trim(),
    }));
    if (!schedule.length) issues.push({ kind: 'MISSING_REQUIRED', location: 'Horarios' });
    const intro = matching('Tal como se indicó en el plan de trabajo');
    change(
      intro,
      paragraphText(intro).replace(
        /para los días \[DIA 1\].*?, quedando/,
        'según la siguiente planificación, quedando',
      ),
    );
    const scheduleRows = paragraphs.filter((node) =>
      /^\[DIA [12]\]\s*\[HORA INICIO/.test(paragraphText(node)),
    );
    if (scheduleRows.length !== 2)
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: 'Prototipos de horarios' },
      ]);
    boundRows(schedule.length);
    block(
      scheduleRows[0],
      scheduleRows[1],
      schedule
        .map(({ day, time }, index) => {
          const node = scheduleRows[index % scheduleRows.length];
          return copy(node, node, [node], [`${day} a horas ${time}`]);
        })
        .join(''),
    );
    change(
      matching('[AULA 1]'),
      schedule.length
        ? `Las clases se desarrollaron de manera presencial en: ${schedule
            .map(({ day, room }) => `${day}: ${room}`)
            .join('; ')}.`
        : 'Ambientes no registrados.',
    );
    const communication = matching('MEDIOS DE NOTIFICACIÓN Y COMUNICACIÓN');
    const platform = matching('PLATAFORMA DE GESTIÓN DE APRENDIZAJE');
    if (data.communication?.trim())
      change(communication, `MEDIOS DE NOTIFICACIÓN Y COMUNICACIÓN\n${data.communication.trim()}`);
    if (data.platform?.trim())
      change(platform, `PLATAFORMA DE GESTIÓN DE APRENDIZAJE\n${data.platform.trim()}`);

    const date = byText('[FECHA ASISTENCIA]');
    const duration = byText('DURACIÓN: 135 minutos.');
    const activity = byText('[ACTIVIDAD CLASE]');
    const note = byText('[CLASE NO TOMADA EN CUENTA PARA LA ASISTENCIA (SI CORRESPONDE)]');
    block(
      date,
      note,
      data.classes
        .map((item) => {
          const description = [
            item.excluded ? 'Clase excluida del cómputo del informe.' : '',
            item.observation?.trim(),
          ]
            .filter(Boolean)
            .join(' ');
          return copyEdits(date, note, [
            ...setParagraph(
              xml,
              date,
              `${formatDocumentDate(item.date)} · ${item.topic?.trim() || 'Sin tema'}`,
            ),
            ...setParagraph(
              xml,
              duration,
              item.durationMinutes === null
                ? 'Duración real no registrada'
                : `DURACIÓN: ${formatDocumentNumber(item.durationMinutes)} minutos.`,
            ),
            ...setParagraph(xml, activity, item.activity?.trim() || 'Sin actividad'),
            ...(description
              ? setParagraph(xml, note, description)
              : [{ start: note.start, end: note.end, value: '' }]),
          ]);
        })
        .join(''),
    );
    table('[TABLA DETALLE PRACTICAS]', data.practices?.students.length, () =>
      practiceTables(data, issues),
    );
    const suspension = matching('Sobre las clases no realizadas');
    if (data.suspensions?.trim()) change(suspension, data.suspensions.trim());
    else block(suspension, suspension, '');
    table(
      '[TABLA DETALLE ASISTENCIAS]',
      data.attendance?.sessions.length,
      () => attendanceTable(data, issues),
      true,
    );
  }
  return editXml(xml, edits);
}
