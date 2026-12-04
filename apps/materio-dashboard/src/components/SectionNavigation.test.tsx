import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import SectionNavigation from './SectionNavigation';

describe('SectionNavigation', () => {
  it('renders the report heading and a single save action before the section links in the sticky bar', () => {
    const markup = renderToStaticMarkup(
      <SectionNavigation
        label='Secciones del informe'
        items={[
          { id: 'general', label: 'Datos generales' },
          { id: 'review', label: 'Revisión y documentos' },
        ]}
        responsive
        heading={(item) => (
          <>
            <button type='button'>Guardar</button>
            <span data-section-title>{item?.label}</span>
          </>
        )}
      />,
    );

    expect(markup).toContain('aria-label="Secciones del informe"');
    expect(markup).toContain('position:sticky');
    expect(markup).toContain('aria-current="location"');
    expect(markup).toContain('href="#review"');
    expect(markup.match(/>Guardar</g)).toHaveLength(1);
    expect(markup).toContain('background-image:none');
    expect(markup.indexOf('>Guardar<')).toBeLessThan(markup.indexOf('data-section-title'));
    expect(markup.indexOf('>Guardar<')).toBeLessThan(markup.indexOf('href="#general"'));
    expect(markup).not.toContain('overflow-x:auto');
  });
});
