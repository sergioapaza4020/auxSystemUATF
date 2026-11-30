import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import JSZip from 'jszip';
import {
  reportTemplates,
  REPORT_TEMPLATE_VERSION,
  DocumentTemplateError,
} from './document-contract';
import type { ReportDocument, ReportDocumentType, TemplateIssue } from './document-contract';
import { documentCatalog, templateHashes } from './document-catalog';
import { applyDocumentLayout, scalarValues } from './document-layout';
import {
  editXml,
  groupText,
  markerPattern,
  parseXml,
  replaceText,
  textGroups,
  word,
} from './docx-xml';
import type { XmlElement } from './docx-xml';
import { applyPresentationLayout } from './presentation-layout';

const MAX_TEMPLATE = 4 * 1024 * 1024;
const MAX_XML = 4 * 1024 * 1024;
const storyPath = /^word\/(?:document|header\d+|footer\d+|footnotes|endnotes|comments)\.xml$/;

function availableMarkers(nodes: XmlElement[]) {
  return nodes
    .filter((node) => word(node, 'p'))
    .flatMap((paragraph) =>
      textGroups(paragraph).flatMap((group) =>
        [...groupText(group).matchAll(markerPattern())].map(([marker]) => marker),
      ),
    );
}

@Injectable()
export class DocumentTemplateService {
  async inspect(type: ReportDocumentType) {
    const { parts } = await this.open(type);
    return parts.flatMap(({ file, nodes }) =>
      availableMarkers(nodes).map((literal) => ({ file, literal })),
    );
  }

  async generate(
    data: ReportDocument,
  ): Promise<{ buffer: Buffer; notices: readonly TemplateIssue[] }> {
    if (data.version !== REPORT_TEMPLATE_VERSION)
      throw new DocumentTemplateError([
        { kind: 'INVALID_FORMAT', location: 'versión del contrato' },
      ]);
    if (JSON.stringify(data).length > 512 * 1024)
      throw new DocumentTemplateError([
        { kind: 'INVALID_FORMAT', location: 'tamaño del contrato' },
      ]);
    const { zip, parts } = await this.open(data.type);
    const issues: TemplateIssue[] = [];
    try {
      const values = scalarValues(data, issues);
      const rendered = parts.map(({ file, xml, nodes }) => {
        const layout =
          file !== 'word/document.xml'
            ? xml
            : data.type === 'letter' || data.type === 'label'
              ? applyPresentationLayout(xml, nodes, data, issues)
              : applyDocumentLayout(xml, nodes, data, issues);
        const parsed = layout === xml ? nodes : parseXml(layout);
        const edits = parsed
          .filter((node) => word(node, 'p'))
          .flatMap((paragraph) =>
            textGroups(paragraph).flatMap((group) => replaceText(layout, group, values)),
          );
        return { file, xml: editXml(layout, edits), original: xml };
      });
      if (issues.some(({ kind }) => kind === 'MISSING_REQUIRED'))
        throw new DocumentTemplateError(issues);
      for (const { file, xml, original } of rendered) {
        if (xml.length > MAX_XML)
          throw new DocumentTemplateError([
            { kind: 'INVALID_FORMAT', location: 'tamaño del contenido' },
          ]);
        const remaining = availableMarkers(parseXml(xml));
        if (remaining.length)
          throw new DocumentTemplateError(
            [...new Set(remaining)].map((location) => ({ kind: 'UNRESOLVED_MARKER', location })),
          );
        if (xml !== original) zip.file(file, xml);
      }
      return {
        buffer: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }),
        notices: issues,
      };
    } catch (error) {
      if (error instanceof DocumentTemplateError) throw error;
      if (error instanceof Error && error.message === 'XML complexity limit')
        throw new DocumentTemplateError([
          { kind: 'COMPLEXITY_LIMIT', location: 'límite de nodos WordprocessingML' },
        ]);
      throw new DocumentTemplateError([{ kind: 'INVALID_FORMAT', location: data.type }]);
    }
  }

  private async open(type: ReportDocumentType) {
    if (!Object.hasOwn(reportTemplates, type))
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: 'tipo de documento' },
      ]);
    const filePath = join(__dirname, 'templates', reportTemplates[type]);
    try {
      const info = await stat(filePath);
      if (!info.isFile() || info.size > MAX_TEMPLATE) throw new Error('Template size');
      const original = await readFile(filePath);
      if (createHash('sha256').update(original).digest('hex') !== templateHashes[type])
        throw new Error('Unrecognized official asset');
      const zip = await JSZip.loadAsync(original, { checkCRC32: true });
      if (
        !zip.file('[Content_Types].xml') ||
        !zip.file('_rels/.rels') ||
        !zip.file('word/document.xml')
      )
        throw new Error('Invalid OOXML package');
      const parts: { file: string; xml: string; nodes: XmlElement[] }[] = [];
      const found = new Map<string, number>();
      for (const [file, entry] of Object.entries(zip.files)) {
        if (/vbaProject|word\/(?:embeddings|activeX)\//i.test(file))
          throw new Error('Active content');
        if (!storyPath.test(file) && !file.endsWith('.rels') && file !== '[Content_Types].xml')
          continue;
        const xml = await entry.async('string');
        if (xml.length > MAX_XML) throw new Error('XML size');
        const nodes = parseXml(xml);
        if (file.endsWith('.rels')) {
          if (
            nodes.some(
              ({ attributes }) => attributes.TargetMode?.value.toLowerCase() === 'external',
            )
          )
            throw new Error('External relationship');
          continue;
        }
        if (!storyPath.test(file)) continue;
        for (const literal of availableMarkers(nodes))
          found.set(literal, (found.get(literal) ?? 0) + 1);
        parts.push({ file, xml, nodes });
      }
      const expected = Object.entries(documentCatalog[type]);
      if (
        found.size !== expected.length ||
        expected.some(([literal, count]) => found.get(literal) !== count)
      )
        throw new Error('Official marker inventory mismatch');
      return { zip, parts };
    } catch {
      throw new DocumentTemplateError([
        { kind: 'INVALID_TEMPLATE', location: reportTemplates[type] },
      ]);
    }
  }
}
