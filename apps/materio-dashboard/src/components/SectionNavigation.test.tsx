import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import SectionNavigation from './SectionNavigation';

describe('SectionNavigation actions', () => {
  it('keeps actions outside the horizontally scrollable section links', () => {
    const markup = renderToStaticMarkup(
      <SectionNavigation
        label='Secciones del informe'
        items={[
          { id: 'general', label: 'Datos generales' },
          { id: 'review', label: 'Revisión y documentos' },
        ]}
        scrollable
        actions={<button type='button'>Guardar todos los cambios</button>}
      />,
    );

    const itemScroller = markup.indexOf('data-section-navigation-items');
    const actions = markup.indexOf('data-section-navigation-actions');

    expect(markup).toContain('aria-label="Secciones del informe"');
    expect(markup).toContain('href="#general"');
    expect(markup).toContain('href="#review"');
    expect(markup).toContain('Guardar todos los cambios');
    expect(itemScroller).toBeGreaterThan(-1);
    expect(actions).toBeGreaterThan(itemScroller);
    expect(markup.slice(itemScroller, actions)).toContain('</div>');
  });
});
