import { formatReportContactLinks, normalizeReportContactLinks } from './report-contact-links';

describe('report contact links', () => {
  it('defaults each list to empty and formats multiple entries for Word', () => {
    expect(normalizeReportContactLinks(undefined, undefined, 'medium')).toEqual({ links: [] });
    expect(
      formatReportContactLinks([
        { id: 'wa', name: 'WhatsApp', url: 'https://chat.example.test' },
        { id: 'discord', name: 'Discord', url: 'https://discord.example.test' },
      ]),
    ).toBe('WhatsApp: https://chat.example.test\nDiscord: https://discord.example.test');
  });

  it('converts a legacy name and HTTPS link when the split is unambiguous', () => {
    expect(
      normalizeReportContactLinks(undefined, 'WhatsApp: https://chat.example.test', 'medium'),
    ).toEqual({
      links: [{ id: 'legacy-medium-1', name: 'WhatsApp', url: 'https://chat.example.test' }],
    });
  });

  it('preserves ambiguous legacy content and lets an explicit empty list take precedence', () => {
    expect(normalizeReportContactLinks(undefined, 'Solo WhatsApp', 'medium')).toEqual({
      reviewText: 'Solo WhatsApp',
    });
    expect(
      normalizeReportContactLinks([], 'WhatsApp: https://chat.example.test', 'medium'),
    ).toEqual({
      links: [],
    });
  });
});
