import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import JSZip from 'jszip';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { DocumentTemplateError, type ReportDocumentType } from 'src/core/reports/document-contract';
import { DocumentTemplateService } from 'src/core/reports/document-template.service';
import { REPORT_PERMISSION, reportCan } from './report-context.service';
import { ReportDocumentMapper } from './report-document-mapper';
import { ReportsService } from './reports.service';

export class ReportArchiveGenerationError extends Error {
  constructor(
    readonly document: ReportDocumentType,
    readonly templateError: DocumentTemplateError,
  ) {
    super('A document required for the report archive could not be generated');
    this.name = 'ReportArchiveGenerationError';
  }
}

const archiveDocuments = [
  { type: 'label', name: '01_Rotulado.docx' },
  { type: 'letter', name: '02_Carta_Presentacion.docx' },
  { type: 'dsa', name: '03_Informe_DSA.docx' },
  { type: 'final', name: '04_Informe_Final_Auxiliatura.docx' },
] as const satisfies readonly { type: ReportDocumentType; name: string }[];

@Injectable()
export class ReportDocumentService {
  constructor(
    private readonly reports: ReportsService,
    private readonly mapper: ReportDocumentMapper,
    private readonly templates: DocumentTemplateService,
  ) {}

  async generate(
    user: JwtPayload,
    enrollmentId: number,
    type: ReportDocumentType,
    expected?: { contextKey: string; version: number },
  ) {
    if (!reportCan(user, REPORT_PERMISSION))
      throw new ForbiddenException('Acceso a informes requerido');
    const workspace = await this.reports.read(user, enrollmentId, type === 'final');
    const { context } = workspace.academic;
    if (
      expected &&
      (expected.contextKey !== context.contextKey ||
        expected.version !== (workspace.draft?.version ?? 0))
    )
      throw new ConflictException({
        code: 'REPORT_DOCUMENT_STALE',
        message: 'El borrador o la asignación cambió. Recarga el informe antes de descargar.',
      });
    const document = await this.templates.generate(this.mapper.fromWorkspace(workspace, type));
    return { ...document, context };
  }

  async generateAll(
    user: JwtPayload,
    enrollmentId: number,
    expected: { contextKey: string; version: number },
  ) {
    if (!reportCan(user, REPORT_PERMISSION))
      throw new ForbiddenException('Acceso a informes requerido');

    const workspace = await this.reports.read(user, enrollmentId, true);
    const { context } = workspace.academic;
    if (
      expected.contextKey !== context.contextKey ||
      expected.version !== (workspace.draft?.version ?? 0)
    )
      throw new ConflictException({
        code: 'REPORT_DOCUMENT_STALE',
        message: 'El borrador o la asignación cambió. Recarga el informe antes de descargar.',
      });

    const results: Awaited<ReturnType<ReportDocumentService['generate']>>[] = [];
    for (const { type } of archiveDocuments) {
      try {
        const document = await this.templates.generate(this.mapper.fromWorkspace(workspace, type));
        const result = { ...document, context };
        if (!result.buffer.length)
          throw new DocumentTemplateError([
            { kind: 'INVALID_FORMAT', location: 'documento vacío' },
          ]);
        const docx = await JSZip.loadAsync(result.buffer, { checkCRC32: true });
        if (!docx.file('[Content_Types].xml') || !docx.file('word/document.xml'))
          throw new DocumentTemplateError([
            { kind: 'INVALID_FORMAT', location: 'paquete DOCX generado' },
          ]);
        results.push(result);
      } catch (error) {
        if (error instanceof DocumentTemplateError)
          throw new ReportArchiveGenerationError(type, error);
        throw error;
      }
    }

    const archive = new JSZip();
    archiveDocuments.forEach(({ name }, index) => archive.file(name, results[index].buffer));
    const buffer = await archive.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
    const verified = await JSZip.loadAsync(buffer, { checkCRC32: true });
    const entries = Object.entries(verified.files).filter(([, entry]) => !entry.dir);
    if (
      entries.length !== archiveDocuments.length ||
      archiveDocuments.some(({ name }) => !verified.file(name))
    )
      throw new Error('Generated archive failed integrity validation');
    await Promise.all(entries.map(([, entry]) => entry.async('nodebuffer')));

    return { buffer, context: results[0].context };
  }
}
