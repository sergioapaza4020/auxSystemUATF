import { SaxesParser } from 'saxes';

export const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const MAX_XML_NODES = 250_000;

export interface XmlElement {
  name: string;
  local: string;
  uri: string;
  attributes: Record<string, { local: string; uri: string; value: string }>;
  start: number;
  contentStart: number;
  contentEnd: number;
  end: number;
  text: string;
  children: XmlElement[];
}

export interface XmlEdit {
  start: number;
  end: number;
  value: string;
}

export function parseXml(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const nodes: XmlElement[] = [];
  const stack: XmlElement[] = [];
  parser.on('doctype', () => {
    throw new Error('DOCTYPE is not allowed');
  });
  parser.on('opentag', (tag) => {
    if (nodes.length >= MAX_XML_NODES || stack.length >= 100)
      throw new Error('XML complexity limit');
    const node: XmlElement = {
      name: tag.name,
      local: tag.local,
      uri: tag.uri,
      attributes: tag.attributes,
      start: xml.lastIndexOf('<', parser.position - 1),
      contentStart: parser.position,
      contentEnd: parser.position,
      end: parser.position,
      text: '',
      children: [],
    };
    stack.at(-1)?.children.push(node);
    stack.push(node);
    nodes.push(node);
  });
  parser.on('text', (value) => {
    const node = stack.at(-1);
    if (node) node.text += value;
  });
  parser.on('closetag', (tag) => {
    const node = stack.pop()!;
    node.end = parser.position;
    if (!tag.isSelfClosing) node.contentEnd = xml.lastIndexOf('<', node.end - 1);
  });
  parser.write(xml).close();
  return nodes;
}

export function word(node: XmlElement, local: string) {
  return node.uri === WORD_NS && node.local === local;
}

export function textGroups(paragraph: XmlElement) {
  const groups: XmlElement[][] = [[]];
  function collect(node: XmlElement) {
    if (word(node, 'p')) return;
    if (word(node, 't')) {
      groups.at(-1)!.push(node);
      return;
    }
    if (
      ['br', 'tab', 'cr', 'fldChar', 'instrText', 'drawing', 'pict'].some((name) =>
        word(node, name),
      )
    ) {
      if (groups.at(-1)!.length) groups.push([]);
      return;
    }
    node.children.forEach(collect);
  }
  paragraph.children.forEach(collect);
  return groups.filter((group) => group.length);
}

export const groupText = (nodes: XmlElement[]) => nodes.map(({ text }) => text).join('');
export const paragraphText = (node: XmlElement) => textGroups(node).map(groupText).join('\n');

export function editXml(xml: string, edits: XmlEdit[]) {
  const chunks: string[] = [];
  let cursor = 0;
  for (const { start, end, value } of edits.sort((a, b) => a.start - b.start)) {
    if (start < cursor) throw new Error('Overlapping XML edits');
    chunks.push(xml.slice(cursor, start), value);
    cursor = end;
  }
  return chunks.join('') + xml.slice(cursor);
}

export function escapeXml(value: string) {
  // XML 1.0 allows only these code points, including tab, LF and CR.
  // eslint-disable-next-line no-control-regex
  if (/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(value))
    throw new Error('Invalid XML character');
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function writeText(xml: string, node: XmlElement, value: string): XmlEdit {
  let opening = xml.slice(node.start, node.contentStart).replace(/\/>$/, '>');
  if (
    Object.values(node.attributes).some(({ local, uri }) => local === 'space' && uri === XML_NS)
  ) {
    opening = opening.replace(/xml:space\s*=\s*("[^"]*"|'[^']*')/, 'xml:space="preserve"');
  } else opening = opening.slice(0, -1) + ' xml:space="preserve">';
  const closing = xml.slice(node.contentEnd, node.end) || `</${node.name}>`;
  const prefix = node.name.slice(0, -1);
  const text = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(escapeXml)
    .join(`${closing}<${prefix}br/>${opening}`);
  return { start: node.start, end: node.end, value: opening + text + closing };
}

export const markerPattern = () => /\[[\p{L}\d][\p{L}\d ().%/_-]{0,150}\]/gu;

export function replaceText(xml: string, group: XmlElement[], values: ReadonlyMap<string, string>) {
  const source = groupText(group);
  const replacements = [...source.matchAll(markerPattern())].filter(([token]) => values.has(token));
  if (!replacements.length) return [];
  const offsets: number[] = [];
  let offset = 0;
  for (const { text } of group) {
    offsets.push(offset);
    offset += text.length;
  }
  const result = group.map(({ text }) => text);
  for (const match of replacements.reverse()) {
    const first = match.index;
    const last = first + match[0].length;
    for (const [index, node] of group.entries()) {
      const start = offsets[index];
      const end = start + node.text.length;
      if (start >= last || end <= first) continue;
      const insert = first >= start ? values.get(match[0])! : '';
      result[index] =
        result[index].slice(0, Math.max(first - start, 0)) +
        insert +
        result[index].slice(last - start > 0 ? last - start : 0);
    }
  }
  return group.flatMap((node, index) =>
    node.text === result[index] ? [] : [writeText(xml, node, result[index])],
  );
}

export function setParagraph(xml: string, node: XmlElement, value: string) {
  const nodes = textGroups(node).flat();
  if (!nodes.length) throw new Error('Paragraph prototype has no text');
  return nodes.map((text, index) => writeText(xml, text, index === 0 ? value : ''));
}
