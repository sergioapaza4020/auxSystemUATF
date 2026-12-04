import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AuditDiff, auditValue } from './AuditDiff';

describe('AuditDiff', () => {
  it('distinguishes null, absence, zero, false and the empty string', () => {
    expect([null, undefined, 0, false, ''].map(auditValue)).toEqual([
      'Nulo',
      'Campo ausente',
      '0',
      'No (false)',
      'Cadena vacía',
    ]);
  });

  it('renders creation and deletion with an absent state', () => {
    for (const [before, after, action] of [
      [null, { score: 0 }, 'CREATE'],
      [{ score: 0 }, null, 'DELETE'],
    ] as const) {
      const html = renderToStaticMarkup(<AuditDiff before={before} after={after} action={action} />);

      expect(html).toContain('Estado inexistente');
      expect(html).toContain('>0<');
    }
  });

  it('lays out criterion changes and escapes stored strings', () => {
    const html = renderToStaticMarkup(
      <AuditDiff
        before={{ criteria: [{ itemId: 4, percentage: 25 }], name: '<script>' }}
        after={{ criteria: [{ itemId: 4, percentage: 50 }], roleIds: [1, 2] }}
        action='UPDATE'
      />,
    );

    expect(html).toContain('Criterio #4');
    expect(html).toContain('Porcentaje = 25');
    expect(html).toContain('Porcentaje = 50');
    expect(html).toContain('1, 2');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
});
