import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { StatusChip } from './StatusChip';

describe('StatusChip', () => {
  it.each([
    [true, 'Activo', 'Success'],
    [false, 'Inactivo', 'Error'],
    [undefined, 'Desconocido', 'Default'],
    [null, 'Desconocido', 'Default'],
  ] as const)('renders %s as %s with a decorative dot', (active, label, color) => {
    const markup = renderToStaticMarkup(<StatusChip active={active} />);

    expect(markup).toContain(`MuiChip-filled${color}`);
    expect(markup).toContain(`>${label}</span>`);
    expect(markup).toMatch(/<span class="[^"]*" aria-hidden="true"><\/span>/);
    expect(markup).toContain('background-color:currentColor');
  });
});
