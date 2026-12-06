import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { Test } from '@nestjs/testing';
import JSZip from 'jszip';
import { ReportsController } from 'src/controllers/reports/reports.controller';
import { ReportDocumentMapper } from 'src/services/reports/report-document-mapper';
import { ReportDocumentService } from 'src/services/reports/report-document.service';
import { ReportsService } from 'src/services/reports/reports.service';
import { documentCatalog, templateHashes } from './document-catalog';
import {
  DocumentTemplateError,
  REPORT_TEMPLATE_VERSION,
  reportTemplates,
  type DocumentClass,
  type DocumentGrades,
  type ReportDocument,
  type ReportDocumentType,
} from './document-contract';
import { DocumentTemplateService } from './document-template.service';
import { scoreOnHundred } from './document-layout';
import { editXml, parseXml, paragraphText, replaceText, textGroups, word } from './docx-xml';

const templates = new DocumentTemplateService();
const career = 'Ingeniería de Prueba';
const destination = {
  career,
  recipient: 'Claudia Rodríguez',
  recipientTitle: 'Dirección de Ingeniería de Prueba',
};
const base = {
  version: REPORT_TEMPLATE_VERSION,
  identity: {
    subject: 'Álgebra & Análisis <I>',
    code: 'MAT101',
    group: 1,
    period: 'II',
    year: 2026,
    assistant: 'Ana Muñoz',
    teacher: 'Carlos Pérez',
  },
} as const;

const criterion = [
  { id: 1, name: 'Prácticas', percentage: 40, maximumScore: 40 },
  { id: 2, name: 'Proyecto', percentage: 40, maximumScore: 40 },
  { id: 3, name: 'Presentación', percentage: 20, maximumScore: 20 },
];

const classes: DocumentClass[] = [
  {
    sessionId: 1,
    date: '2026-11-01',
    topic: 'Álgebra',
    activity: 'Repaso\nTrabajo grupal',
    durationMinutes: 55,
    excluded: false,
    observation: null,
  },
  {
    sessionId: 2,
    date: '2026-11-01',
    topic: null,
    activity: 'Segunda sesión',
    durationMinutes: null,
    excluded: true,
    observation: 'Motivo documentado',
  },
];

function grades(size: number): DocumentGrades {
  return {
    assistantPercentage: 100,
    criteria: criterion,
    students: Array.from({ length: size }, (_, index) => ({
      enrollmentId: index + 1,
      name: `Estudiante sintético ${index + 1}`,
      ci: index === 0 ? '001234' : null,
      ru: `RU-${index + 1}`,
      criteria: [
        { id: 1, rawScore: 0, weightedScore: 0 },
        { id: 2, rawScore: null, weightedScore: null },
      ],
      final: null,
    })),
  };
}

function fixture(type: ReportDocumentType, size = 1): ReportDocument {
  switch (type) {
    case 'label':
      return { ...base, type, career };
    case 'letter':
      return { ...base, ...destination, type, deliveryDate: '2026-11-27', ci: '001', ru: '002' };
    case 'dsa':
      return {
        ...base,
        type,
        career,
        studentCount: size,
        attendanceAverage: 8.5,
        plannedClasses: 12,
        classes,
        grades: grades(size),
      };
    case 'final':
      return {
        ...base,
        type,
        career,
        grades: grades(size),
        classes,
        schedules: [
          {
            day: 'Lunes',
            start: '08:00',
            end: '09:00',
            room: 'Laboratorio A',
            modality: 'Presencial',
          },
          {
            day: 'Miércoles',
            start: '08:00',
            end: '09:00',
            room: 'Laboratorio B',
            modality: 'Presencial',
          },
          { day: 'Viernes', start: '15:00', end: '16:00', room: null, modality: 'Virtual' },
        ],
        practices: {
          activities: [
            { activityId: 1, activity: 'Práctica 1', date: '2026-10-07' },
            { activityId: 2, activity: 'Práctica 2', date: '2026-10-12' },
          ],
          students: [
            {
              enrollmentId: 1,
              student: 'Estudiante sintético',
              ci: '001234',
              ru: 'RU-1',
              scores: [0, null],
              percentage: 0,
              weightedScore: 0,
            },
          ],
        },
        attendance: {
          sessions: [{ sessionId: 2, date: '2026-11-01', counted: true }],
          students: [
            {
              enrollmentId: 1,
              student: 'Estudiante sintético',
              ci: '001234',
              ru: 'RU-1',
              statuses: ['EXCUSED'],
              percentage: 50,
              weightedScore: 20,
            },
          ],
        },
      };
  }
}

const types: ReportDocumentType[] = ['label', 'letter', 'dsa', 'final'];
const sha = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const paragraphs = (xml: string) =>
  parseXml(xml)
    .filter((node) => word(node, 'p'))
    .map(paragraphText);

describe('Official DOCX templates', () => {
  it.each([
    [6, 10, 60],
    [8.5, 10, 85],
    [10, 10, 100],
    [15, 20, 75],
    [4.5, 6, 75],
    [3, 4, 75],
    [7.5, 10, 75],
    [0, 10, 0],
  ])(
    'normalizes weighted score %s/%s to %s on the 100-point scale',
    (weighted, maximum, expected) => {
      expect(scoreOnHundred(weighted, maximum)).toBe(expected);
    },
  );

  it('does not normalize pending values or invalid maximums', () => {
    expect(scoreOnHundred(null, 10)).toBeNull();
    expect(scoreOnHundred(0, 0)).toBeNull();
    expect(scoreOnHundred(1, -1)).toBeNull();
    expect(scoreOnHundred(1, Number.NaN)).toBeNull();
  });

  it.each(['dsa', 'final'] as const)(
    'shows criterion and total weighted scores with their 100-point equivalents in the %s table',
    async (type) => {
      const original = fixture(type);
      if (original.type !== 'dsa' && original.type !== 'final')
        throw new Error('Expected an academic report fixture');
      const scaledGrades: DocumentGrades = {
        assistantPercentage: 10,
        criteria: [
          { id: 1, name: 'Prácticas', percentage: 60, maximumScore: 6 },
          { id: 2, name: 'Asistencia', percentage: 40, maximumScore: 4 },
        ],
        students: [
          {
            enrollmentId: 1,
            name: 'Estudiante sintético',
            ci: '001234',
            ru: 'RU-1',
            criteria: [
              { id: 1, rawScore: 75, weightedScore: 4.5 },
              { id: 2, rawScore: 75, weightedScore: 3 },
            ],
            final: 7.5,
          },
        ],
      };
      const data: ReportDocument =
        original.type === 'dsa'
          ? { ...original, grades: scaledGrades }
          : {
              ...original,
              grades: scaledGrades,
              practices: {
                activities: [{ activityId: 1, activity: 'Práctica evaluada', date: '2026-10-07' }],
                students: [
                  {
                    enrollmentId: 1,
                    student: 'Estudiante sintético',
                    ci: '001234',
                    ru: 'RU-1',
                    scores: [75],
                    percentage: 75,
                    weightedScore: 4.5,
                  },
                ],
              },
              attendance: {
                sessions: [{ sessionId: 1, date: '2026-11-01', counted: true }],
                students: [
                  {
                    enrollmentId: 1,
                    student: 'Estudiante sintético',
                    ci: '001234',
                    ru: 'RU-1',
                    statuses: ['PRESENT'],
                    percentage: 75,
                    weightedScore: 3,
                  },
                ],
              },
            };

      const { buffer } = await templates.generate(data);
      const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
      const xml = await zip.file('word/document.xml')!.async('string');
      const rendered = paragraphs(xml).join('\n');

      expect(rendered).toContain('Prácticas PONDERADO (6 PTS.)');
      expect(rendered).toContain('Prácticas (100 PTS.)');
      expect(rendered).toContain('Asistencia PONDERADO (4 PTS.)');
      expect(rendered).toContain('Asistencia (100 PTS.)');
      expect(rendered).toContain('TOTAL AUXILIATURA PONDERADO (10 PTS.)');
      expect(rendered).toContain('TOTAL AUXILIATURA (100 PTS.)');
      expect(rendered).toContain('4,5');
      expect(rendered).toContain('75');
      expect(rendered).toContain('3');
      expect(rendered).toContain('7,5');
    },
  );

  it('reports invalid scales in the generated table without emitting NaN or dividing by zero', async () => {
    const original = fixture('final');
    if (original.type !== 'final' || !original.grades)
      throw new Error('Expected a final report fixture with grades');
    const invalid: ReportDocument = {
      ...original,
      grades: {
        assistantPercentage: 0,
        criteria: [{ id: 1, name: 'Prácticas', percentage: 0, maximumScore: 0 }],
        students: [
          {
            ...original.grades.students[0],
            criteria: [{ id: 1, rawScore: 0, weightedScore: 0 }],
            final: 0,
          },
        ],
      },
    };

    const { buffer, notices } = await templates.generate(invalid);
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');

    expect(xml).toContain('máximo inválido');
    expect(xml).toContain('Escala inválida');
    expect(xml).not.toContain('NaN');
    expect(notices).toContainEqual({
      kind: 'INVALID_SCALE',
      location: 'Puntaje máximo del criterio Prácticas',
    });
    expect(notices).toContainEqual({
      kind: 'INVALID_SCALE',
      location: 'Escala total de la auxiliatura',
    });
  });

  it.each(types)(
    'preserves the official package and renders %s without leaving markers',
    async (type) => {
      const sourcePath = join(__dirname, 'templates', reportTemplates[type]);
      const before = await readFile(sourcePath);
      expect(sha(before)).toBe(templateHashes[type]);
      const inventory = await templates.inspect(type);
      expect(inventory).toHaveLength(
        Object.values(documentCatalog[type]).reduce((sum, value) => sum + value, 0),
      );
      const input = await JSZip.loadAsync(before);
      const { buffer } = await templates.generate(fixture(type));
      const output = await JSZip.loadAsync(buffer, { checkCRC32: true });
      expect(
        Object.keys(output.files)
          .filter((path) => !output.files[path].dir)
          .sort(),
      ).toEqual(
        Object.keys(input.files)
          .filter((path) => !input.files[path].dir)
          .sort(),
      );
      for (const path of Object.keys(input.files)) {
        if (path !== 'word/document.xml' && !input.files[path].dir)
          expect(sha(await output.file(path)!.async('nodebuffer'))).toBe(
            sha(await input.file(path)!.async('nodebuffer')),
          );
      }
      const originalXml = await input.file('word/document.xml')!.async('string');
      const xml = await output.file('word/document.xml')!.async('string');
      const rendered = paragraphs(xml).join('\n');
      expect(rendered).toContain(base.identity.subject);
      for (const token of Object.keys(documentCatalog[type])) expect(rendered).not.toContain(token);
      for (const marker of ['sectPr', 'drawing', 'pict', 'txbxContent', 'br']) {
        const count = (fragment: string) =>
          parseXml(fragment).filter(
            (node) =>
              word(node, marker) &&
              (marker !== 'br' || node.attributes['w:type']?.value === 'page'),
          ).length;
        expect(count(xml)).toBe(count(originalXml));
      }
      expect(sha(await readFile(sourcePath))).toBe(sha(before));
      if (type === 'label') expect(rendered.split(base.identity.teacher)).toHaveLength(5);
      if (type === 'letter') {
        expect(rendered).toContain('viernes 27 de noviembre de 2026');
        expect(rendered).toContain(destination.recipient);
        expect(rendered).toContain('Artículo 41');
        expect(rendered).toContain('C.I. 001 - R.U. 002');
      }
      if (type === 'dsa') {
        expect(rendered).toContain(career);
        expect(rendered).toContain('16,67%');
        expect(rendered).not.toContain('\n40\n');
        expect(rendered).toContain('01/11/2026');
        expect(rendered).toContain('Segunda sesión');
      }
      if (type === 'final') {
        expect(rendered).toContain(career.toLocaleUpperCase('es'));
        expect(rendered).not.toContain('CARRERA CARRERA');
        expect(rendered).not.toContain('Sobre las clases no realizadas');
        expect(rendered).toContain('Viernes');
        expect(rendered).toMatch(/Presentación\s*:\s*20 %/);
        expect(rendered).toContain('DURACIÓN: 55 minutos.');
        expect(rendered).not.toContain('135 minutos');
        expect(rendered).toContain('Permiso');
      }
    },
  );

  it.each([0, 1, 30, 57])('renders a dynamic table for %i students', async (size) => {
    const { buffer, notices } = await templates.generate(fixture('dsa', size));
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');
    const rendered = paragraphs(xml).join('\n');
    expect(rendered.match(/Estudiante sintético \d+/g) ?? []).toHaveLength(size);
    if (size === 0)
      expect(notices).toContainEqual({
        kind: 'EMPTY_TABLE',
        location: '[LISTA FINAL DE CALIFICACIONES DE ESTUDIANTES]',
      });
    else {
      expect(rendered).toContain('Estudiante sintético 1\n0\n0\nPendiente');
      expect(xml).toContain('<w:tblHeader/>');
    }
  });

  it('renders practice and attendance matrices with real identifiers, dates and distinct states', async () => {
    const data = fixture('final');
    if (data.type !== 'final') throw new Error('Expected final report fixture');
    data.attendance = {
      sessions: [
        { sessionId: 2, date: '2026-11-01', counted: true },
        { sessionId: 3, date: '2026-11-01', counted: true },
        { sessionId: 4, date: '2026-11-02', counted: false },
      ],
      students: [
        {
          enrollmentId: 1,
          student: 'Estudiante sintético',
          ci: '001234',
          ru: 'RU-1',
          statuses: ['EXCUSED', 'PRESENT', 'ABSENT'],
          percentage: 75,
          weightedScore: 30,
        },
      ],
    };
    const { buffer, notices } = await templates.generate(data);
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');
    const rendered = paragraphs(xml).join('\n');

    expect(rendered).toContain('Nro.');
    expect(rendered).toContain('C.I.');
    expect(rendered).toContain('R.U.');
    expect(rendered).toContain('Práctica 1');
    expect(rendered).toContain('07/10/2026');
    expect(rendered).toContain('0');
    expect(rendered).toContain('Pendiente');
    expect(rendered).toContain('Sesión 1');
    expect(rendered).toContain('Sesión 2');
    expect(rendered).toContain('✓');
    expect(rendered).toContain('✗');
    expect(rendered).toContain('P');
    expect(rendered).toContain('—');
    expect(rendered).toContain('ASISTENCIAS PONDERADO (máximo no configurado)');
    expect(rendered).toContain('ASISTENCIAS (100 PTS.)');
    expect(notices).toContainEqual({
      kind: 'INVALID_SCALE',
      location: 'Criterio de Asistencia no configurado',
    });
    expect(xml).not.toContain('<w:textDirection');
    expect(xml).toContain('<w:tblLayout w:type="fixed"/>');
    expect(xml.match(/<w:tblBorders>/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('prints an ungraded practice as zero and keeps all attendance content horizontal', async () => {
    const data = fixture('final');
    if (data.type !== 'final' || !data.grades)
      throw new Error('Expected final report fixture with grades');
    data.practices = {
      activities: [{ activityId: 1, activity: 'Práctica sin nota', date: '2026-10-07' }],
      students: data.grades.students.map((student) => ({
        enrollmentId: student.enrollmentId,
        student: student.name,
        ci: student.ci,
        ru: student.ru,
        scores: [null],
        percentage: 0,
        weightedScore: 0,
      })),
    };
    data.attendance = {
      sessions: [{ sessionId: 1, date: '2026-11-01', counted: true }],
      students: data.grades.students.map((student) => ({
        enrollmentId: student.enrollmentId,
        student: student.name,
        ci: student.ci,
        ru: student.ru,
        statuses: [null],
        percentage: 0,
        weightedScore: 0,
      })),
    };

    const { buffer } = await templates.generate(data);
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');
    const nodes = parseXml(xml);
    const practiceTable = nodes.find(
      (node) => word(node, 'tbl') && xml.slice(node.start, node.end).includes('Práctica sin nota'),
    );
    const practiceText = practiceTable
      ? nodes
          .filter(
            (node) =>
              word(node, 't') && node.start >= practiceTable.start && node.end <= practiceTable.end,
          )
          .map(({ text }) => text)
          .join(' ')
      : '';

    expect(practiceText).toContain('0');
    expect(practiceText).not.toContain('Pendiente');
    expect(xml).not.toContain('<w:textDirection');
  });

  it('splits wide practice and attendance matrices into repeated-header blocks', async () => {
    const data = fixture('final');
    if (data.type !== 'final') throw new Error('Expected final report fixture');
    data.practices = {
      activities: Array.from({ length: 10 }, (_, index) => ({
        activityId: 100 + index,
        activity: `Práctica ${index + 1}`,
        date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      })),
      students: [
        {
          enrollmentId: 1,
          student: 'Estudiante sintético',
          ci: '001234',
          ru: 'RU-1',
          scores: Array.from({ length: 10 }, (_, index) => (index === 0 ? 0 : null)),
          percentage: 0,
          weightedScore: 0,
        },
      ],
    };
    data.attendance = {
      sessions: Array.from({ length: 10 }, (_, index) => ({
        sessionId: index + 1,
        date: `2026-11-${String(index + 1).padStart(2, '0')}`,
        counted: true,
      })),
      students: [
        {
          enrollmentId: 1,
          student: 'Estudiante sintético',
          ci: '001234',
          ru: 'RU-1',
          statuses: Array.from({ length: 10 }, () => 'PRESENT' as const),
          percentage: 100,
          weightedScore: 40,
        },
      ],
    };
    const { buffer } = await templates.generate(data);
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');
    const rendered = paragraphs(xml).join('\n');

    expect(rendered).toContain('Práctica 10');
    expect(rendered).toContain('10/10/2026');
    expect(rendered).toContain('10/11/2026');
    expect(xml.match(/<w:tblHeader\/>/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it('generates the final report for 100 students, 12 practices and 40 sessions', async () => {
    const data = fixture('final', 100);
    if (data.type !== 'final') throw new Error('Expected final report fixture');
    if (!data.grades) throw new Error('Expected grade data in fixture');
    data.practices = {
      activities: Array.from({ length: 12 }, (_, index) => ({
        activityId: index + 1,
        activity: `Práctica ${index + 1}`,
        date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      })),
      students: data.grades.students.map((student) => ({
        enrollmentId: student.enrollmentId,
        student: student.name,
        ci: student.ci,
        ru: student.ru,
        scores: Array.from({ length: 12 }, (_, index) => (index === 0 ? 0 : null)),
        percentage: 0,
        weightedScore: 0,
      })),
    };
    data.attendance = {
      sessions: Array.from({ length: 40 }, (_, index) => ({
        sessionId: index + 1,
        date: `2026-11-${String((index % 28) + 1).padStart(2, '0')}`,
        counted: true,
      })),
      students: data.grades.students.map((student) => ({
        enrollmentId: student.enrollmentId,
        student: student.name,
        ci: student.ci,
        ru: student.ru,
        statuses: Array.from({ length: 40 }, () => 'PRESENT' as const),
        percentage: 100,
        weightedScore: 40,
      })),
    };

    const { buffer } = await templates.generate(data);
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('Práctica 12');
    expect(xml).toContain('100');
    expect(xml).toContain('40');
    expect(xml).not.toContain('<w:textDirection');
  });

  it('distinguishes required absence, invalid format and empty optional tables', async () => {
    await expect(
      templates.generate({
        ...base,
        ...destination,
        type: 'letter',
        deliveryDate: null,
        ci: null,
        ru: '1',
      }),
    ).rejects.toMatchObject({
      issues: [
        { kind: 'MISSING_REQUIRED', location: '[CI]' },
        { kind: 'MISSING_REQUIRED', location: '[FECHA DE REALIZACION]' },
      ],
    });
    await expect(
      templates.generate({
        ...base,
        ...destination,
        type: 'letter',
        deliveryDate: '2026-02-31',
        ci: '1',
        ru: '1',
      }),
    ).rejects.toBeInstanceOf(DocumentTemplateError);
    await expect(
      templates.generate({
        ...base,
        type: 'label',
        career,
        identity: { ...base.identity, subject: '[AÑO]' },
      }),
    ).rejects.toMatchObject({ issues: [{ kind: 'UNRESOLVED_MARKER', location: '[AÑO]' }] });
    const noClasses = await templates.generate({
      ...base,
      type: 'dsa',
      studentCount: 0,
      attendanceAverage: 0,
      plannedClasses: 12,
      classes: [],
      grades: grades(0),
    });
    expect(noClasses.notices).toContainEqual({ kind: 'EMPTY_TABLE', location: 'Clases' });
  });

  it('resolves fragmented markers inside a header without consuming adjacent runs or paragraph boundaries', () => {
    const xml =
      '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>A [SIG</w:t></w:r><w:r><w:t>LA] [CI] Z</w:t></w:r></w:p><w:p><w:r><w:t>[CI</w:t></w:r></w:p><w:p><w:r><w:t>]</w:t></w:r></w:p></w:hdr>';
    const edits = parseXml(xml)
      .filter((node) => word(node, 'p'))
      .flatMap((node) =>
        textGroups(node).flatMap((group) =>
          replaceText(
            xml,
            group,
            new Map([
              ['[SIGLA]', 'Ñ & Ó'],
              ['[CI]', '001'],
            ]),
          ),
        ),
      );
    expect(paragraphs(editXml(xml, edits))).toEqual(['A Ñ & Ó 001 Z', '[CI', ']']);
  });

  it.each(['Juan Pérez', 'Lic. María Flores', 'Dr. Carlos Rojas'])(
    'prints the registered teacher name %s in the label and DSA downloads and in the ZIP',
    async (teacher) => {
      const expected = { contextKey: '1:1:1:1:1', version: 0 };
      const app = await Test.createTestingModule({
        controllers: [ReportsController],
        providers: [
          ReportDocumentService,
          { provide: DocumentTemplateService, useValue: templates },
          {
            provide: ReportsService,
            useValue: {
              read: () => ({
                academic: { context: { ...base.identity, contextKey: expected.contextKey } },
                draft: null,
              }),
            },
          },
          {
            provide: ReportDocumentMapper,
            useValue: {
              fromWorkspace: (_workspace: unknown, type: ReportDocumentType) => ({
                ...fixture(type),
                identity: { ...base.identity, teacher },
              }),
            },
          },
        ],
      }).compile();
      try {
        const controller = app.get(ReportsController);
        const user = {
          idUser: 1,
          idSession: 1,
          username: 'fixture',
          email: '',
          roles: ['SUPERADMIN'],
          permissions: [],
        };
        const direct = await controller.download(user, 1, 'rotulado', expected);
        const joint = await controller.downloadAll(user, 1, expected);
        const pkg = await JSZip.loadAsync(await buffer(direct.getStream()), { checkCRC32: true });
        const archive = await JSZip.loadAsync(await buffer(joint.getStream()), {
          checkCRC32: true,
        });
        const jointLabel = await JSZip.loadAsync(
          await archive.file('01_Rotulado.docx')!.async('nodebuffer'),
          {
            checkCRC32: true,
          },
        );
        const xml = await pkg.file('word/document.xml')!.async('string');
        const lines = paragraphs(xml).filter((text) => /^Docente\b/i.test(text));

        expect(lines).toEqual(Array<string>(4).fill(`Docente\n: ${teacher}`));
        expect(xml).toBe(await jointLabel.file('word/document.xml')!.async('string'));
        expect(xml.match(/<wp:extent\b[^>]*\bcy="1885950"/g)).toHaveLength(2);
        expect(xml.match(/height:148\.5pt;/g)).toHaveLength(2);
        expect(xml).toContain('<wp:posOffset>1996440</wp:posOffset>');

        const dsa = await controller.download(user, 1, 'dsa', expected);
        const dsaPackage = await JSZip.loadAsync(await buffer(dsa.getStream()), {
          checkCRC32: true,
        });
        const archivedDsa = await JSZip.loadAsync(
          await archive.file('03_Informe_DSA.docx')!.async('nodebuffer'),
          { checkCRC32: true },
        );
        const dsaXml = await dsaPackage.file('word/document.xml')!.async('string');

        expect(paragraphs(dsaXml).filter((line) => line.includes(teacher))).toEqual([teacher]);
        expect(dsaXml).toBe(await archivedDsa.file('word/document.xml')!.async('string'));
      } finally {
        await app.close();
      }
    },
  );

  it('expands both printable label boxes without truncating long names', async () => {
    const subject =
      'Arquitectura de Sistemas Distribuidos y Diseño de Infraestructura Computacional de Alto Rendimiento';
    const assistant = 'María Fernanda Alejandra de los Ángeles Quiñones Rodríguez de la Vega';
    const data = {
      ...base,
      type: 'label',
      career,
      identity: {
        ...base.identity,
        subject,
        assistant,
        code: 'SIS-DISTRIBUIDOS-AVANZADOS-2026',
        group: 12,
      },
    } as const;
    const { buffer } = await templates.generate(data);
    const pkg = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const xml = await pkg.file('word/document.xml')!.async('string');
    const nodes = parseXml(xml);
    expect(nodes.filter(({ name }) => name === 'wp:extent')).toHaveLength(2);
    expect(
      nodes.filter(
        ({ name, attributes }) => name === 'wp:extent' && Number(attributes.cy?.value) > 1885950,
      ),
    ).toHaveLength(2);
    expect(paragraphs(xml).filter((text) => text.includes(subject))).toHaveLength(4);
    expect(paragraphs(xml).filter((text) => text.includes(assistant))).toHaveLength(4);
    await expect(
      templates.generate({ ...data, identity: { ...data.identity, subject: 'W'.repeat(1000) } }),
    ).rejects.toMatchObject({
      issues: [{ kind: 'LAYOUT_OVERFLOW', location: 'Espacio de impresión del rotulado' }],
    });
  });
});
