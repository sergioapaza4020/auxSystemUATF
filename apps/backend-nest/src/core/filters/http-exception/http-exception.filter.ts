import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response, Request } from 'express';
import { QueryFailedError } from 'typeorm';
import { toPublicHttpMessage, unexpectedHttpMessage } from './http-message';

const academicToolConflicts = new Map([
  ['academic_tool_attendance', 'Control de asistencia no habilitado para esta materia.'],
  ['academic_tool_practices', 'Registro de prácticas no habilitado para esta materia.'],
  [
    'academic_tool_attendance_open',
    'Cierra o cancela la sesión de asistencia abierta antes de deshabilitar el control.',
  ],
]);

@Catch()
export class HttpExceptionFilter<T> implements ExceptionFilter {
  catch(exception: T, host: ArgumentsHost) {
    const ctx = host.switchToHttp();

    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const qrRequest = /\/attendances\/sessions\/[^/]+\/(?:qr|combined|audit)(?:[/?-]|$)/.test(
      request.url,
    );
    if (qrRequest) {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Referrer-Policy', 'no-referrer');
    }

    const driver: unknown = exception instanceof QueryFailedError ? exception.driverError : null;
    const academicToolMessage =
      driver &&
      typeof driver === 'object' &&
      'code' in driver &&
      driver.code === '23514' &&
      'constraint' in driver &&
      typeof driver.constraint === 'string'
        ? academicToolConflicts.get(driver.constraint)
        : undefined;

    const status = academicToolMessage
      ? HttpStatus.CONFLICT
      : exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      academicToolMessage ??
      (exception instanceof HttpException ? exception.getResponse() : unexpectedHttpMessage);

    const rawMessage =
      typeof exceptionResponse === 'object' && exceptionResponse !== null
        ? (exceptionResponse as { message?: string | string[] }).message
        : exceptionResponse;
    const code =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'code' in exceptionResponse &&
      typeof exceptionResponse.code === 'string'
        ? exceptionResponse.code
        : undefined;
    const message =
      typeof rawMessage === 'string'
        ? toPublicHttpMessage(rawMessage, status)
        : Array.isArray(rawMessage)
          ? rawMessage.map((item: unknown) =>
              typeof item === 'string' ? toPublicHttpMessage(item, status) : item,
            )
          : rawMessage;

    response.status(status).json({
      status: false,
      statusCode: status,
      message,
      ...(code !== undefined ? { code } : {}),
      path: qrRequest ? request.url.split('?')[0] : request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
