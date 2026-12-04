import {
  DocumentTemplateError,
  type ReportDocument,
  type TemplateIssue,
} from './document-contract';
import {
  editXml,
  paragraphText,
  setParagraph,
  textGroups,
  word,
  writeText,
  type XmlEdit,
  type XmlElement,
} from './docx-xml';

export type PresentationDocument = Extract<ReportDocument, { type: 'label' | 'letter' }>;

function expandLabels(
  xml: string,
  nodes: XmlElement[],
  data: Extract<PresentationDocument, { type: 'label' }>,
): XmlEdit[] {
  const { assistant, teacher, subject, code } = data.identity;
  const lines = [data.career, subject, code, `Univ. ${assistant ?? ''}`, teacher].reduce(
    (sum, value) => {
      // Reserve the label column on the first line and the full width on continuations.
      return (value ?? '').split(/\r\n?|\n/).reduce((extra, line, index) => {
        const width = [...line].reduce(
          (total, char) =>
            total +
            (/\s/u.test(char) ? 4 : /[MW@]/u.test(char) ? 14 : /\p{Lu}/u.test(char) ? 10 : 8),
          0,
        );
        return extra + (index ? 1 : 0) + Math.ceil(Math.max(0, width - (index ? 475 : 330)) / 475);
      }, sum);
    },
    0,
  );
  if (!lines) return [];
  const delta = lines * 20;
  if (delta > 150)
    throw new DocumentTemplateError([
      { kind: 'LAYOUT_OVERFLOW', location: 'Espacio de impresión del rotulado' },
    ]);

  const emu = delta * 12700;
  const extents = nodes.filter(
    ({ name, attributes }) =>
      (name === 'wp:extent' || name === 'a:ext') && attributes.cy?.value === '1885950',
  );
  const positions = nodes
    .filter(({ name }) => name === 'wp:positionV')
    .flatMap(({ children }) =>
      children.filter(({ name, text }) => name === 'wp:posOffset' && text === '1996440'),
    );
  const fallbacks = nodes.filter(
    ({ name, attributes }) =>
      name === 'v:shape' && /(?:^|;)height:148\.5pt;/.test(attributes.style?.value ?? ''),
  );
  if (extents.length !== 4 || positions.length !== 1 || fallbacks.length !== 2)
    throw new DocumentTemplateError([
      { kind: 'INVALID_TEMPLATE', location: 'Tamaño de los cuadros del rotulado' },
    ]);

  const opening = (node: XmlElement, update: (tag: string) => string): XmlEdit => ({
    start: node.start,
    end: node.contentStart,
    value: update(xml.slice(node.start, node.contentStart)),
  });
  return [
    ...extents.map((node) =>
      opening(node, (tag) => tag.replace('cy="1885950"', `cy="${1885950 + emu}"`)),
    ),
    ...positions.map((node) => ({
      start: node.contentStart,
      end: node.contentEnd,
      value: String(1996440 + emu),
    })),
    ...fallbacks.map((node) =>
      opening(node, (tag) =>
        tag
          .replace(';height:148.5pt;', `;height:${148.5 + delta}pt;`)
          .replace(';margin-top:157.2pt;', `;margin-top:${157.2 + delta}pt;`),
      ),
    ),
  ];
}

export function applyPresentationLayout(
  xml: string,
  nodes: XmlElement[],
  data: PresentationDocument,
  issues: TemplateIssue[],
) {
  const paragraphs = nodes.filter((node) => word(node, 'p'));
  const requireText = (value: string | null | undefined, location: string) => {
    if (!value?.trim()) issues.push({ kind: 'MISSING_REQUIRED', location });
    return value?.trim() ?? '';
  };
  if (data.type === 'label') {
    const career = requireText(data.career, 'Carrera');
    const slots = paragraphs.filter((node) => /^Carrera\b/i.test(paragraphText(node)));
    if (slots.length !== 4)
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: 'Carrera del rotulado' },
      ]);
    const edits = slots.flatMap((node) => {
      const group = textGroups(node).at(-1);
      if (!group || group.length !== 3 || group[0].text !== ':')
        throw new DocumentTemplateError([
          { kind: 'INVALID_TEMPLATE', location: 'Línea de carrera' },
        ]);
      return writeText(xml, group[2], career);
    });
    return editXml(xml, [...edits, ...expandLabels(xml, nodes, data)]);
  }

  // The package hash pins these five paragraphs to the official letter layout.
  const edits = [
    [2, 'A la atención de:'],
    [3, requireText(data.recipient, 'Destinatario institucional')],
    [4, requireText(data.recipientTitle, 'Cargo y unidad del destinatario')],
    [8, 'De mi consideración:'],
    [17, data.career ?? ''],
  ] as const;
  if (paragraphs.length !== 19)
    throw new DocumentTemplateError([
      { kind: 'INVALID_TEMPLATE', location: 'Distribución de la carta' },
    ]);
  return editXml(
    xml,
    edits.flatMap(([index, value]) => setParagraph(xml, paragraphs[index], value)),
  );
}
