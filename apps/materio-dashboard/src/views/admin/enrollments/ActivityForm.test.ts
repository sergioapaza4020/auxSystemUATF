import { createElement } from 'react';

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ActivityForm } from './ActivityForm';

describe('Activity form', () => {
  it.each([null, { idActivity: 1, name: 'Práctica', dueDate: '2026-10-20', isActive: true }])(
    'renders creation/editing with a deadline and no manual order',
    (initialValue) => {
      const html = renderToString(createElement(ActivityForm, { initialValue, onChange: () => undefined }));

      expect(html).toContain('Nombre de la actividad');
      expect(html).toContain('Fecha de entrega');
      expect(html).toContain('Participa en el promedio');
      expect(html).toContain('Incluir en informes');
      expect(html).not.toContain('Orden');
      expect(html).not.toContain('type="number"');
      if (initialValue) expect(html).toContain('value="20/10/2026"');
    },
  );

  it('describes both independent switches and disables only participation when grades exist', () => {
    const html = renderToString(createElement(ActivityForm, { participationLocked: true, onChange: () => undefined }));

    const switches = html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];

    expect(switches).toHaveLength(2);
    expect(switches[0]).toContain('disabled');
    expect(switches[1]).not.toContain('disabled');

    for (const input of switches) {
      const description = input.match(/aria-describedby="([^"]+)"/)?.[1];

      expect(description).toBeTruthy();
      expect(html).toContain(`id="${description}"`);
    }

    expect(html).toContain('este criterio ya tiene calificaciones registradas');
  });
});
