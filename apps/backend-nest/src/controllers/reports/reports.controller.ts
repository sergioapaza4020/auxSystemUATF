import {
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  StreamableFile,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { ReportUpdateDto } from 'src/dtos/reports/report-draft.dto';
import { REPORT_PERMISSION } from 'src/services/reports/report-context.service';
import { ReportsService } from 'src/services/reports/reports.service';
import { ReportDocumentService } from 'src/services/reports/report-document.service';
import { ReportDownloadDto } from 'src/dtos/reports/report-download.dto';
import { DocumentTemplateError } from 'src/core/reports/document-contract';
import { ReportArchiveGenerationError } from 'src/services/reports/report-document.service';

// The global whitelist would otherwise strip unknown keys before strict validation.
type ReportBody = Readonly<ReportUpdateDto>;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const ZIP_MIME = 'application/zip';

function filenamePart(value: string | number) {
  return (
    String(value)
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 80) || 'NA'
  );
}

function invalidDocumentMessage(issues: DocumentTemplateError['issues']) {
  const locations = issues.map(({ location }) => location);
  if (locations.includes('tamaño del contrato'))
    return 'El volumen de datos del informe excede el límite de generación.';
  if (locations.includes('límite de celdas') || locations.includes('límite de filas'))
    return 'Una tabla del informe excede el tamaño permitido.';
  if (locations.includes('fecha ISO'))
    return 'Hay una fecha académica inválida en los datos del informe.';
  return 'Los datos no pudieron convertirse en un documento válido.';
}

const complexityMessage = 'El informe supera el límite técnico de complejidad del documento.';
const labelOverflowMessage =
  'Los textos del rotulado exceden el espacio disponible para imprimir ambos cuadros.';

@ApiBearerAuth('access-token')
@ApiTags('Academic reports')
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly documents: ReportDocumentService,
  ) {}

  @Permissions(REPORT_PERMISSION)
  @Header('Cache-Control', 'no-store')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  @ApiProduces(ZIP_MIME)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Get('contexts/:idEnrollment/documents/all')
  async downloadAll(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) id: number,
    @Query() expected: ReportDownloadDto,
  ) {
    try {
      const { buffer, context } = await this.documents.generateAll(user, id, expected);
      const filename = `Informes_Auxiliatura_${filenamePart(context.code)}_G${filenamePart(context.group)}_${filenamePart(context.period)}-${filenamePart(context.year)}.zip`;
      return new StreamableFile(buffer, {
        type: ZIP_MIME,
        disposition: `attachment; filename="${filename}"`,
        length: buffer.length,
      });
    } catch (error) {
      if (!(error instanceof ReportArchiveGenerationError)) throw error;
      const issues = error.templateError.issues;
      const missingFields = issues
        .filter(({ kind }) => kind === 'MISSING_REQUIRED')
        .map(({ location }) => location);
      const invalidTemplate = issues.some(({ kind }) => kind === 'INVALID_TEMPLATE');
      const unresolved = issues.some(({ kind }) => kind === 'UNRESOLVED_MARKER');
      const status = invalidTemplate
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.UNPROCESSABLE_ENTITY;
      const documentName =
        error.document === 'label'
          ? 'el rotulado'
          : error.document === 'letter'
            ? 'la carta de presentación'
            : error.document === 'dsa'
              ? 'el Informe DSA'
              : 'el Informe Final de Auxiliatura';
      const message = invalidTemplate
        ? `No se pudo generar ${documentName}: la plantilla oficial no está disponible.`
        : unresolved
          ? `No se pudo generar ${documentName}: contiene campos sin resolver.`
          : missingFields.length
            ? `No se pudo generar ${documentName}. Falta información obligatoria: ${missingFields.join(', ')}.`
            : `No se pudo generar ${documentName}. ${
                issues.some(({ kind }) => kind === 'COMPLEXITY_LIMIT')
                  ? complexityMessage
                  : issues.some(({ kind }) => kind === 'LAYOUT_OVERFLOW')
                    ? labelOverflowMessage
                    : invalidDocumentMessage(issues)
              }`;
      throw new HttpException(
        {
          code: 'REPORT_ARCHIVE_DOCUMENT_FAILED',
          message,
        },
        status,
      );
    }
  }

  @Permissions(REPORT_PERMISSION)
  @Header('Cache-Control', 'no-store')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  @ApiProduces(DOCX_MIME)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Get('contexts/:idEnrollment/documents/:document')
  async download(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) id: number,
    @Param('document') document: string,
    @Query() expected: ReportDownloadDto,
  ) {
    if (
      document !== 'rotulado' &&
      document !== 'carta' &&
      document !== 'dsa' &&
      document !== 'final'
    )
      throw new NotFoundException({
        code: 'REPORT_DOCUMENT_NOT_AVAILABLE',
        message: 'Documento no disponible.',
      });
    try {
      const type =
        document === 'rotulado'
          ? 'label'
          : document === 'carta'
            ? 'letter'
            : document === 'dsa'
              ? 'dsa'
              : 'final';
      const { buffer, context } = await this.documents.generate(user, id, type, expected);
      const prefix =
        type === 'label'
          ? 'Rotulado'
          : type === 'letter'
            ? 'Carta_Presentacion'
            : type === 'dsa'
              ? 'Informe_DSA'
              : 'Informe_Final_Auxiliatura';
      const filename = `${prefix}_${filenamePart(context.code)}_G${filenamePart(context.group)}_${filenamePart(context.period)}-${filenamePart(context.year)}.docx`;
      return new StreamableFile(buffer, {
        type: DOCX_MIME,
        disposition: `attachment; filename="${filename}"`,
        length: buffer.length,
      });
    } catch (error) {
      if (!(error instanceof DocumentTemplateError)) throw error;
      const missing = error.issues
        .filter(({ kind }) => kind === 'MISSING_REQUIRED')
        .map(({ location }) => location);
      if (missing.length)
        throw new HttpException(
          { code: 'REPORT_DOCUMENT_MISSING_FIELDS', message: missing },
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      if (error.issues.some(({ kind }) => kind === 'INVALID_TEMPLATE'))
        throw new HttpException(
          {
            code: 'REPORT_TEMPLATE_UNAVAILABLE',
            message: 'La plantilla oficial no está disponible.',
          },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      if (error.issues.some(({ kind }) => kind === 'UNRESOLVED_MARKER'))
        throw new HttpException(
          {
            code: 'REPORT_DOCUMENT_UNRESOLVED',
            message: 'El documento contiene campos sin resolver.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      if (error.issues.some(({ kind }) => kind === 'LAYOUT_OVERFLOW'))
        throw new HttpException(
          {
            code: 'REPORT_LABEL_OVERFLOW',
            message: labelOverflowMessage,
          },
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      if (error.issues.some(({ kind }) => kind === 'COMPLEXITY_LIMIT'))
        throw new HttpException(
          {
            code: 'REPORT_DOCUMENT_COMPLEXITY_LIMIT',
            message: complexityMessage,
          },
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      throw new HttpException(
        {
          code: 'REPORT_DOCUMENT_INVALID',
          message: invalidDocumentMessage(error.issues),
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  @Permissions(REPORT_PERMISSION)
  @Header('Cache-Control', 'no-store')
  @Get('contexts')
  list(@CurrentUser() user: JwtPayload) {
    return this.reports.list(user);
  }

  @Permissions(REPORT_PERMISSION)
  @Header('Cache-Control', 'no-store')
  @Get('contexts/:idEnrollment')
  read(@CurrentUser() user: JwtPayload, @Param('idEnrollment', ParseIntPipe) id: number) {
    return this.reports.read(user, id);
  }

  @ApiBody({ type: ReportUpdateDto })
  @Permissions(REPORT_PERMISSION)
  @Header('Cache-Control', 'no-store')
  @Patch('contexts/:idEnrollment/draft')
  async update(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) id: number,
    @Body(
      new ValidationPipe({
        expectedType: ReportUpdateDto,
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
      }),
    )
    dto: ReportBody,
  ) {
    return { data: await this.reports.update(user, id, dto) };
  }
}
