import React from 'react';

import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { ReportContactLinkList } from './ReportContactLinkList';

const props = {
  title: 'Medios de comunicación',
  addLabel: 'Agregar medio de comunicación',
  nameLabel: 'Nombre del medio de comunicación',
  urlLabel: 'Enlace del medio de comunicación',
  namePlaceholder: 'Ej.: WhatsApp',
  urlPlaceholder: 'https://...',
  onChange: vi.fn(),
};

describe('ReportContactLinkList', () => {
  it('starts with only the add action and no empty row', () => {
    const html = renderToStaticMarkup(<ReportContactLinkList {...props} entries={[]} />);

    expect(html).toContain('+ Agregar medio de comunicación');
    expect(html).not.toContain('<input');
  });

  it('shows editable name and HTTPS link fields for each persisted row', () => {
    const html = renderToStaticMarkup(
      <ReportContactLinkList
        {...props}
        entries={[{ id: 'media-1', name: 'WhatsApp', url: 'https://chat.example.test' }]}
      />,
    );

    expect(html).toContain('Nombre del medio de comunicación');
    expect(html).toContain('Enlace del medio de comunicación');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('https://chat.example.test');
    expect(html).toContain('Eliminar medios de comunicación WhatsApp');
  });
});
