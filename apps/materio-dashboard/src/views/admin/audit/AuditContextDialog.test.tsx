import { renderToStaticMarkup } from 'react-dom/server';

import { expect, it } from 'vitest';

import type { AuditContextSection } from '@/interfaces/audit-log.interface';
import { ContextSection } from './AuditContextDialog';

const empty: AuditContextSection = {
  course: null,
  semester: null,
  group: null,
  career: null,
  faculty: null,
  enrollmentId: null,
  enrollmentAvailable: null,
  user: null,
  academicRole: null,
};

it('renders the recorded group, current labels and the user ID separately from enrollment', () => {
  const html = renderToStaticMarkup(
    <ContextSection
      title='Contexto anterior'
      data={{
        ...empty,
        course: { id: 4, label: 'Análisis II', code: 'SIS-517' },
        semester: { id: 1, label: 'II-2026' },
        group: 0,
        enrollmentId: 24,
        enrollmentAvailable: false,
        user: { id: 18, label: 'María López' },
        academicRole: 'STUDENT',
      }}
    />,
  );

  for (const text of [
    'Análisis II',
    'SIS-517',
    'II-2026',
    'María López',
    'ID de usuario · 18',
    'ID de matrícula · 24',
    'Estudiante',
    'Registro histórico no disponible',
  ])
    expect(html).toContain(text);
  expect(html).toContain('Grupo');
  expect(html).toContain('· 0');
});

it('shows an empty context and does not invent labels for removed records', () => {
  expect(renderToStaticMarkup(<ContextSection title='Información académica' data={empty} />)).toContain(
    'No hay contexto académico registrado',
  );
  expect(
    renderToStaticMarkup(
      <ContextSection title='Información académica' data={{ ...empty, faculty: { id: 2, label: null } }} />,
    ),
  ).toContain('Registro histórico no disponible');
});
