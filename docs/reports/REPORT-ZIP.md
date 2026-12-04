# REPORT-ZIP — Descarga conjunta de documentos

## Implementación

El endpoint autenticado `GET /api/reports/contexts/:idEnrollment/documents/all` reutiliza `ReportsService`, `ReportDocumentMapper` y `DocumentTemplateService`. Lee una sola vez el contexto académico completo y valida `contextKey` y versión del borrador antes de generar, para que los cuatro documentos utilicen el mismo estado de datos. Genera secuencialmente los tipos `label`, `letter`, `dsa` y `final`.

Cada resultado debe ser un DOCX no vacío con `[Content_Types].xml` y `word/document.xml`, y se carga con comprobación CRC antes de incorporarlo. El ZIP usa `STORE` porque los DOCX ya son archivos ZIP; no se escribe a disco. Antes de responder se valida la integridad CRC del archivo comprimido, que contiene exactamente:

1. `01_Rotulado.docx`
2. `02_Carta_Presentacion.docx`
3. `03_Informe_DSA.docx`
4. `04_Informe_Final_Auxiliatura.docx`

La respuesta usa `application/zip`, `Content-Disposition: attachment` y `Cache-Control: no-store`. El nombre se construye con sigla, grupo, semestre y gestión saneados. El endpoint no acepta nombres de plantilla ni rutas del cliente.

## Permisos y errores

El endpoint usa `REPORT_PERMISSION`, la misma autorización de las descargas individuales y la verificación de titularidad de `ReportsService`. Un contexto cambiado devuelve conflicto. Si falla la validación de uno de los documentos, no se construye ni entrega un ZIP parcial; la respuesta `REPORT_ARCHIVE_DOCUMENT_FAILED` señala el documento y describe los datos pendientes de forma segura.

## Interfaz

La tarjeta **Descargar todos los informes** aparece debajo de las cuatro tarjetas individuales. Se deshabilita cuando falta información obligatoria, hay conflicto o existe otra descarga activa. Antes de la petición llama al guardado unificado existente y espera la confirmación del servidor. Durante la operación muestra progreso indeterminado; no inventa un porcentaje. Axios valida MIME, firma ZIP, tamaño no vacío y nombre de archivo, interpreta errores JSON y libera la URL temporal.

## Recursos y limitaciones

La generación es secuencial, en memoria y sin archivos persistentes. Reutiliza los límites de complejidad de cada DOCX y comprime sin recalcular la compresión interna de sus paquetes. El ZIP mantiene temporalmente los cuatro buffers de salida hasta terminar la respuesta; no se ha medido el comportamiento bajo solicitudes simultáneas de alta concurrencia. No se añadieron límites globales ni una dependencia nueva.

## Verificación

- Pruebas unitarias frontend para respuesta ZIP, errores y liberación de URL temporal.
- Prueba HTTP con PostgreSQL temporal: autorización, datos incompletos con documento bloqueante, respuesta ZIP, cuatro nombres exactos, CRC, extracción y validez estructural de cada DOCX.
- Prueba Edge con API real y datos sintéticos: descargas individuales y ZIP, acceso denegado y persistencia del borrador.
- En la integración se compara el borrador, calificaciones y asistencias antes y después de generar.

Las plantillas y endpoints individuales no se modificaron. No se usó NeonDB, no se ejecutaron migraciones remotas, no se desplegó y no se hicieron commits ni pushes.
