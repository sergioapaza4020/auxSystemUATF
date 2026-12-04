import { isAxiosError } from 'axios';

import { instance } from './config/config';

import type { ReportContext, ReportDraft, ReportUpdate, ReportWorkspace } from '@/interfaces/reports/report.interface';

export async function getReportContexts() {
  return (await instance.get<{ data: ReportContext[] }>('/reports/contexts')).data.data;
}

export async function getReportWorkspace(id: number) {
  return (await instance.get<{ data: ReportWorkspace }>(`/reports/contexts/${id}`)).data.data;
}

export async function saveReportDraft(id: number, update: ReportUpdate) {
  return (await instance.patch<{ data: ReportDraft }>(`/reports/contexts/${id}/draft`, update)).data.data;
}

export type PresentationDocument = 'rotulado' | 'carta' | 'dsa' | 'final';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const ZIP_MIME = 'application/zip';

type ReportArchiveErrorPayload = {
  code?: string;
  message?: string | string[];
};

function hasMediaType(header: unknown, expected: string) {
  return typeof header === 'string' && header.split(';', 1)[0].trim().toLowerCase() === expected;
}

export async function downloadPresentationDocument(
  id: number,
  type: PresentationDocument,
  params: { contextKey: string; version: number },
) {
  try {
    const { data, headers } = await instance.get<Blob>(`/reports/contexts/${id}/documents/${type}`, {
      params,
      responseType: 'blob',
      headers: { Accept: DOCX_MIME },
    });

    const signature = new Uint8Array(await data.slice(0, 4).arrayBuffer());
    const mediaType: unknown = headers['content-type'];

    if (!hasMediaType(mediaType, DOCX_MIME) || ![80, 75, 3, 4].every((byte, index) => signature[index] === byte))
      throw new Error('El servidor no entregó un documento Word válido.');

    const disposition: unknown = headers['content-disposition'];

    const filename =
      typeof disposition === 'string' ? /filename="([a-zA-Z0-9_-]+\.docx)"/.exec(disposition)?.[1] : undefined;

    const url = URL.createObjectURL(data);
    const link = document.createElement('a');

    link.href = url;
    link.download =
      filename ??
      (type === 'rotulado'
        ? 'Rotulado.docx'
        : type === 'carta'
          ? 'Carta_Presentacion.docx'
          : type === 'dsa'
            ? 'Informe_DSA.docx'
            : 'Informe_Final_Auxiliatura.docx');
    document.body.appendChild(link);

    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch (failure) {
    if (!isAxiosError<Blob>(failure)) throw failure;
    const response = failure.response;

    if (response?.status === 401 || response?.status === 403) throw new Error('No tienes acceso a este documento.');
    if (response?.status === 404) throw new Error('El contexto o documento no está disponible.');
    if (response?.status === 409) throw new Error('El borrador o la asignación cambió. Recarga el informe.');

    if (response?.data instanceof Blob && response.data.size <= 32768) {
      const raw = await response.data.text();
      let payload: {
        code?: string;
        message?: string | string[];
        issues?: { kind: string; location: string }[];
      } | null = null;

      try {
        payload = JSON.parse(raw) as {
          code?: string;
          message?: string | string[];
          issues?: { kind: string; location: string }[];
        } | null;
      } catch {
        // Invalid responses use the generic error below.
      }

      if (payload?.code === 'REPORT_DOCUMENT_MISSING_FIELDS' && Array.isArray(payload.message))
        throw new Error(`Información obligatoria pendiente: ${payload.message.join(', ')}.`);
      if (payload?.code === 'REPORT_TEMPLATE_UNAVAILABLE') throw new Error('La plantilla oficial no está disponible.');
      if (payload?.code === 'REPORT_DOCUMENT_UNRESOLVED') throw new Error('El documento contiene campos sin resolver.');
      if (payload?.code === 'REPORT_DOCUMENT_COMPLEXITY_LIMIT')
        throw new Error('El Informe Final contiene demasiados datos tabulares para procesar en una sola generación.');
      if (payload?.code === 'REPORT_LABEL_OVERFLOW')
        throw new Error('Los textos del rotulado exceden el espacio disponible para imprimir ambos cuadros.');

      if (payload?.code === 'REPORT_DOCUMENT_INVALID') {
        if (typeof payload.message === 'string' && payload.message.trim()) throw new Error(payload.message);

        const locations = payload.issues?.map(({ location }) => location) ?? [];

        if (locations.includes('tamaño del contrato'))
          throw new Error('El volumen de datos del informe excede el límite de generación.');
        if (locations.includes('límite de celdas') || locations.includes('límite de filas'))
          throw new Error('Una tabla del informe excede el tamaño permitido.');
        if (locations.includes('fecha ISO'))
          throw new Error('Hay una fecha académica inválida en los datos del informe.');
        throw new Error('Los datos no permiten generar un documento válido.');
      }
    }

    throw new Error('No se pudo descargar el documento. Intenta de nuevo.');
  }
}

export async function downloadAllPresentationDocuments(id: number, params: { contextKey: string; version: number }) {
  try {
    const { data, headers } = await instance.get<Blob>(`/reports/contexts/${id}/documents/all`, {
      params,
      responseType: 'blob',
      headers: { Accept: ZIP_MIME },
    });

    const signature = new Uint8Array(await data.slice(0, 4).arrayBuffer());
    const mediaType: unknown = headers['content-type'];

    if (
      !hasMediaType(mediaType, ZIP_MIME) ||
      ![80, 75, 3, 4].every((byte, index) => signature[index] === byte) ||
      data.size === 0
    )
      throw new Error('El servidor no entregó un archivo ZIP válido.');

    const disposition: unknown = headers['content-disposition'];

    const filename =
      typeof disposition === 'string' ? /filename="([a-zA-Z0-9_-]+\.zip)"/.exec(disposition)?.[1] : undefined;

    const url = URL.createObjectURL(data);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename ?? 'Informes_Auxiliatura.zip';
    document.body.appendChild(link);

    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch (failure) {
    if (!isAxiosError<Blob>(failure)) throw failure;
    const response = failure.response;

    if (response?.status === 401 || response?.status === 403) throw new Error('No tienes acceso a estos informes.');
    if (response?.status === 404) throw new Error('El contexto académico no está disponible.');
    if (response?.status === 409) throw new Error('El borrador o la asignación cambió. Recarga el informe.');

    if (response?.data instanceof Blob && response.data.size <= 32768) {
      let payload: ReportArchiveErrorPayload | null = null;

      try {
        payload = JSON.parse(await response.data.text()) as ReportArchiveErrorPayload;
      } catch {
        // Keep the generic message for non-JSON or malformed responses.
      }

      if (payload?.code === 'REPORT_ARCHIVE_DOCUMENT_FAILED' && payload.message)
        throw new Error(Array.isArray(payload.message) ? payload.message.join(' ') : payload.message);
      if (payload?.code === 'REPORT_DOCUMENT_STALE')
        throw new Error('El borrador o la asignación cambió. Recarga el informe.');
    }

    throw new Error('No se pudieron generar los cuatro informes. Revisa la información e intenta de nuevo.');
  }
}
