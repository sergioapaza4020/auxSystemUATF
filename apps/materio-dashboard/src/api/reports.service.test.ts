import { afterEach, describe, expect, it, vi } from 'vitest';

import { downloadAllPresentationDocuments, downloadPresentationDocument } from './reports.service';

const get = vi.hoisted(() => vi.fn());

vi.mock('./config/config', () => ({ instance: { get } }));

const expected = { contextKey: '1:1:1:1:1', version: 3 };
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('presentation document downloads', () => {
  afterEach(() => {
    get.mockReset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('uses the requested context and saved version and releases the temporary URL', async () => {
    vi.useFakeTimers();
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:document');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
    vi.stubGlobal('window', { setTimeout });
    get.mockResolvedValue({
      data: new Blob([new Uint8Array([80, 75, 3, 4])]),
      headers: { 'content-type': mime, 'content-disposition': 'attachment; filename="Rotulado_MAT_G12_II-2026.docx"' },
    });
    await downloadPresentationDocument(1, 'rotulado', expected);
    expect(get).toHaveBeenCalledWith('/reports/contexts/1/documents/rotulado', {
      params: expected,
      responseType: 'blob',
      headers: { Accept: mime },
    });
    expect(link.download).toBe('Rotulado_MAT_G12_II-2026.docx');
    expect(create).toHaveBeenCalledTimes(1);
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(link.remove).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:document');
  });

  it('does not download an erroneous JSON response as Word', async () => {
    get.mockResolvedValue({ data: new Blob(['{"message":"error"}']), headers: { 'content-type': 'application/json' } });
    await expect(downloadPresentationDocument(1, 'carta', expected)).rejects.toThrow('documento Word válido');
  });

  it.each(['rotulado', 'carta', 'dsa', 'final'] as const)(
    'accepts a valid DOCX for %s with a parameterized media type',
    async (type) => {
      const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };

      vi.useFakeTimers();
      vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
      vi.stubGlobal('window', { setTimeout });
      get.mockResolvedValue({
        data: new Blob([new Uint8Array([80, 75, 3, 4])]),
        headers: {
          'content-type': `${mime}; charset=binary`,
          'content-disposition': 'attachment; filename="Informe.docx"',
        },
      });
      await downloadPresentationDocument(1, type, expected);
      expect(link.download).toBe('Informe.docx');
      expect(link.click).toHaveBeenCalledOnce();
      vi.runAllTimers();
    },
  );

  it.each([403, 409, 422])('reports errors from a binary request with status %i', async (status) => {
    get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status,
        data: new Blob([JSON.stringify({ code: 'REPORT_DOCUMENT_MISSING_FIELDS', message: ['RU'] })]),
      },
    });
    const message = { 403: 'No tienes acceso', 409: 'Recarga el informe', 422: 'RU' }[status];

    await expect(downloadPresentationDocument(1, 'carta', expected)).rejects.toThrow(message);
  });

  it('shows a safe explanation for oversized report data', async () => {
    get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: new Blob([
          JSON.stringify({
            code: 'REPORT_DOCUMENT_INVALID',
            issues: [{ kind: 'INVALID_FORMAT', location: 'tamaño del contrato' }],
          }),
        ]),
      },
    });

    await expect(downloadPresentationDocument(1, 'final', expected)).rejects.toThrow(
      'volumen de datos del informe excede el límite',
    );
  });

  it('preserves the public generation reason for a 422 JSON error without issues', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');

    get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: new Blob([
          JSON.stringify({
            code: 'REPORT_DOCUMENT_INVALID',
            message: 'El volumen de datos del informe excede el límite de generación.',
          }),
        ]),
      },
    });

    await expect(downloadPresentationDocument(1, 'final', expected)).rejects.toThrow('volumen de datos');
    expect(create).not.toHaveBeenCalled();
  });

  it('identifies the Word complexity guard without exposing implementation details', async () => {
    get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: new Blob([JSON.stringify({ code: 'REPORT_DOCUMENT_COMPLEXITY_LIMIT' })]),
      },
    });

    await expect(downloadPresentationDocument(1, 'final', expected)).rejects.toThrow('demasiados datos tabulares');
  });

  it('downloads the ZIP from the authorized context and releases its temporary URL', async () => {
    vi.useFakeTimers();
    const link = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:archive');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    vi.stubGlobal('document', { createElement: () => link, body: { appendChild: vi.fn() } });
    vi.stubGlobal('window', { setTimeout });
    get.mockResolvedValue({
      data: new Blob([new Uint8Array([80, 75, 3, 4])]),
      headers: {
        'content-type': 'application/zip',
        'content-disposition': 'attachment; filename="Informes_Auxiliatura_MAT_G1_II-2026.zip"',
      },
    });

    await downloadAllPresentationDocuments(7, expected);

    expect(get).toHaveBeenCalledWith('/reports/contexts/7/documents/all', {
      params: expected,
      responseType: 'blob',
      headers: { Accept: 'application/zip' },
    });
    expect(link.download).toBe('Informes_Auxiliatura_MAT_G1_II-2026.zip');
    expect(create).toHaveBeenCalledTimes(1);
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(link.remove).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:archive');
  });

  it('identifies which document prevents creating the complete ZIP', async () => {
    get.mockRejectedValue({
      isAxiosError: true,
      response: {
        status: 422,
        data: new Blob([
          JSON.stringify({
            code: 'REPORT_ARCHIVE_DOCUMENT_FAILED',
            message: 'No se pudo generar el Informe DSA. Falta esquema de calificaciones.',
          }),
        ]),
      },
    });

    await expect(downloadAllPresentationDocuments(1, expected)).rejects.toThrow(
      'No se pudo generar el Informe DSA. Falta esquema de calificaciones.',
    );
  });

  it('does not start a ZIP download when the response is JSON or has the wrong MIME type', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');

    get.mockResolvedValue({
      data: new Blob(['{"code":"REPORT_ARCHIVE_DOCUMENT_FAILED"}']),
      headers: { 'content-type': 'application/json' },
    });

    await expect(downloadAllPresentationDocuments(1, expected)).rejects.toThrow('archivo ZIP válido');
    expect(create).not.toHaveBeenCalled();
  });
});
