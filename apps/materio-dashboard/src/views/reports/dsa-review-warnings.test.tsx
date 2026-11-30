import React from 'react';

import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import type { ReportWorkspace } from '@/interfaces/reports/report.interface';
import { ReportRequiredWarnings } from './ReportRequiredWarnings';
import { requiredDocumentWarnings } from './dsa-review-warnings';

function workspace(
  statuses: ('complete' | 'optional' | 'missing' | 'unavailable')[],
  finalStatus: 'complete' | 'optional' | 'missing' | 'unavailable' = 'missing',
): ReportWorkspace {
  return {
    academic: {
      context: {
        enrollmentId: 1,
        contextKey: '1:1:1:1:1',
        subject: 'Materia',
        code: 'MAT',
        group: 1,
        period: 'I',
        year: 2026,
      },
      assistant: { name: 'Auxiliar', ci: '1', ru: '2' },
      careers: [],
      teachers: [],
      students: [],
      grades: null,
      activities: [],
      sessions: null,
      attendanceAverage: null,
    },
    draft: null,
    form: {
      careerOptions: [],
      careerId: null,
      careerName: null,
      careerUnavailable: false,
      teacherName: '',
      plannedClasses: 40,
      days: {},
      slots: {},
      scheduleReview: { schedules: [], needsReview: [], extraSchedules: 0 },
      scheduleConflict: false,
    },
    missingSessionIds: [],
    documents: [
      {
        type: 'dsa',
        ready: false,
        checks: statuses.map((status, index) => ({ label: `Control ${index}`, status })),
      },
      {
        type: 'final',
        ready: false,
        checks: [{ label: 'Final pendiente', status: finalStatus }],
      },
    ],
  };
}

describe('requiredDocumentWarnings', () => {
  it('returns only required missing checks for the requested document', () => {
    const report = workspace(['complete', 'optional', 'unavailable', 'missing']);

    expect(requiredDocumentWarnings(report, 'dsa')).toEqual([{ label: 'Control 3', status: 'missing' }]);
    expect(requiredDocumentWarnings(report, 'final')).toEqual([{ label: 'Final pendiente', status: 'missing' }]);
  });

  it('excludes optional, unavailable and complete checks and returns no warnings when none are missing', () => {
    const report = workspace(['complete', 'optional', 'unavailable']);

    expect(requiredDocumentWarnings(report, 'dsa')).toEqual([]);
    expect(requiredDocumentWarnings(workspace([], 'optional'), 'final')).toEqual([]);
  });

  it('renders only error chips and omits the entire block when the document has no missing fields', () => {
    const finalWorkspace = workspace(['missing'], 'missing');

    const finalMarkup = renderToStaticMarkup(
      <ReportRequiredWarnings
        workspace={finalWorkspace}
        document='final'
        title='Información necesaria para el Informe Final'
      />,
    );

    const emptyMarkup = renderToStaticMarkup(
      <ReportRequiredWarnings
        workspace={workspace([], 'optional')}
        document='final'
        title='Información necesaria para el Informe Final'
      />,
    );

    expect(finalMarkup).toContain('Información necesaria para el Informe Final');
    expect(finalMarkup).toContain('Final pendiente');
    expect(finalMarkup).toContain('MuiChip-colorError');
    expect(emptyMarkup).toBe('');
  });
});
