import type { ReportContactLinkDto } from 'src/dtos/reports/report-draft.dto';

export interface NormalizedReportContactLinks {
  links?: ReportContactLinkDto[];
  reviewText?: string;
}

export function normalizeReportContactLinks(
  links: ReportContactLinkDto[] | null | undefined,
  legacyText: string | null | undefined,
  idPrefix: 'medium' | 'platform',
): NormalizedReportContactLinks {
  if (Array.isArray(links)) return { links };
  const raw = legacyText?.trim();
  if (!raw) return { links: [] };

  const match = raw.match(/^(.+?)\s*(?::|[-–—])\s*(https:\/\/\S+)\s*$/i);
  if (match) {
    const name = match[1].trim();
    const url = match[2].trim();
    try {
      if (name && new URL(url).protocol === 'https:')
        return { links: [{ id: `legacy-${idPrefix}-1`, name, url }] };
    } catch {
      // Keep legacy text intact when it cannot be parsed safely.
    }
  }

  return { reviewText: legacyText ?? raw };
}

export function formatReportContactLinks(links: ReportContactLinkDto[] | undefined) {
  return links?.length ? links.map(({ name, url }) => `${name}: ${url}`).join('\n') : null;
}
