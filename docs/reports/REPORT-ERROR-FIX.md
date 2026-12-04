# REPORT-ERROR-FIX

## Alcance

Revisión sobre `dev` con PostgreSQL temporal, NestJS y un usuario sintético en Edge. Se preservaron los cambios locales y se siguió la convención de documentación de REPORT. Los casos de error se prepararon de forma independiente del flujo que genera archivos válidos.

## Reproducción y correcciones

| Caso                                                   | Evidencia previa a la corrección                                                                                                                                                                                          | Cambio                                                                                                                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conflicto después de guardar                           | En el hook, el PATCH devolvió la versión 2 y la consulta de revisión rechazó el contexto con 409 `REPORT_CONTEXT_CHANGED`. El método devolvió éxito y permitía confirmar la descarga.                                     | La revisión cambia el editor a conflicto y bloquea guardado y descarga hasta recargar. Conserva el borrador que el PATCH ya confirmó.                                                                                                 |
| Cambio de matrícula en la misma instancia de la página | La prueba Edge descargó los archivos de la matrícula 1. Al navegar a la matrícula 2 sin recargar el documento, el formulario seguía en el primer semestre y la prueba agotó la espera del segundo.                        | El estado del editor y su carga se vinculan a la matrícula por su ID. El nuevo ID monta su propio editor.                                                                                                                             |
| Cambio de grupo simultáneo al PATCH                    | En PostgreSQL, otra transacción pudo confirmar el cambio de grupo después de la validación del `contextKey` y antes de persistir el borrador. El PATCH respondió 200 para el grupo anterior.                              | La transacción toma un bloqueo compartido sobre la materia y relee el grupo antes de verificar la clave. El bloqueo de escritura que ya existía sobre la matrícula sigue protegiendo la comparación y la actualización de la versión. |
| Diagnóstico de generación incompleto                   | Con el error del generador «tamaño del contrato», la respuesta HTTP devolvió 422 `REPORT_DOCUMENT_INVALID` y un mensaje general. El filtro global conserva `code` y `message` y descarta `issues`, donde estaba la causa. | Reports traduce causas conocidas a mensajes públicos específicos. El cliente lee el mensaje en el error binario. El ZIP conserva su política de todo o nada e identifica el documento y la razón del fallo.                           |

## Versiones y persistencia

El controlador devuelve `{ data: borrador }`. El interceptor construye la respuesta HTTP con un único nivel `data` para el borrador y conserva el `data` interno que contiene campos y clases. El cliente usa la versión confirmada para el siguiente PATCH. El ZIP y los documentos individuales validan la versión y el `contextKey` antes de generar.

La prueba de PostgreSQL cubre el guardado inicial con versión 0, dos escrituras concurrentes con la misma versión que producen 200 y 409 `REPORT_DRAFT_VERSION_CONFLICT`, y una escritura posterior usando la versión vigente. El caso de catálogo se prueba de forma separada. Primero se intenta cambiar el grupo durante el PATCH y después del cierre de la transacción. El contexto nuevo inicia su propio borrador.

En Edge, con la clave `1:1:1:1:1`, los dos PATCH manuales enviaron 7 y 8. Tras recargar, el GET devolvió la versión 9, el nombre normalizado del docente y la nota editada desde Horarios. Las 16 clases planificadas se conservaron. PostgreSQL confirmó los valores persistidos. Durante la prueba de catálogo, PostgreSQL devolvió `55P03` a la actualización concurrente con un tiempo de espera deliberadamente corto. La actualización del catálogo tuvo éxito después del PATCH. Un PATCH posterior con la clave anterior devolvió 409 `REPORT_CONTEXT_CHANGED`.

## Descargas observadas

Cada solicitud fue GET bajo `/api/reports/contexts/1/documents`, con `contextKey=1:1:1:1:1` y `version=10`. Las cinco devolvieron 200 y un cuerpo binario. Los códigos y mensajes de error corresponden a los casos separados de la tabla siguiente. El MIME DOCX es `application/vnd.openxmlformats-officedocument.wordprocessingml.document`. La prueba Edge añadió `charset=binary` a la cabecera para mantener la cobertura de la corrección anterior.

| Sufijo      | HTTP | MIME              | Archivo                                        |
| ----------- | ---- | ----------------- | ---------------------------------------------- |
| `/rotulado` | 200  | DOCX              | `Rotulado_MAT_G1_I-2026.docx`                  |
| `/carta`    | 200  | DOCX              | `Carta_Presentacion_MAT_G1_I-2026.docx`        |
| `/dsa`      | 200  | DOCX              | `Informe_DSA_MAT_G1_I-2026.docx`               |
| `/final`    | 200  | DOCX              | `Informe_Final_Auxiliatura_MAT_G1_I-2026.docx` |
| `/all`      | 200  | `application/zip` | `Informes_Auxiliatura_MAT_G1_I-2026.zip`       |

Se validaron el CRC, la estructura OOXML y el contenido XML principal de cada DOCX. El ZIP incluyó las cuatro entradas y su contenido principal coincidió con las descargas individuales. El frontend rechazó una respuesta JSON en las pruebas del cliente.

| Condición                                                                | Resultado                                                                                                                                                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dos PATCH con la misma versión                                           | Un 200 y un 409 `REPORT_DRAFT_VERSION_CONFLICT`                                                                                                                                                 |
| PATCH con la clave anterior después de cambiar el grupo                  | 409 `REPORT_CONTEXT_CHANGED`                                                                                                                                                                    |
| GET `/carta` con la versión 9 cuando la vigente era 10                   | 409 `REPORT_DOCUMENT_STALE`. «El borrador o la asignación cambió. Recarga el informe antes de descargar.»                                                                                       |
| Ausencia simulada del archivo de rotulado                                | 503 `REPORT_TEMPLATE_UNAVAILABLE`                                                                                                                                                               |
| Borrador incompleto para carta o DSA                                     | 422 `REPORT_DOCUMENT_MISSING_FIELDS`. El ZIP identifica la carta pendiente y responde 422 `REPORT_ARCHIVE_DOCUMENT_FAILED`.                                                                     |
| Exceso de tamaño simulado en el generador                                | 422 `REPORT_DOCUMENT_INVALID`. «El volumen de datos del informe excede el límite de generación.» En el ZIP se identifica el rotulado y se conserva la misma causa.                              |
| Marcador pendiente y límite de complejidad                               | El motor cubre marcadores no resueltos y el cliente prueba el manejo de `REPORT_DOCUMENT_COMPLEXITY_LIMIT`. El escenario de descargas reales usa plantillas íntegras y datos dentro del límite. |
| Descargas individuales y ZIP sin sesión, sin permiso o de otra matrícula | 401 sin sesión y 403 en ambos casos de autorización                                                                                                                                             |

## Archivos modificados

- `apps/backend-nest/src/controllers/reports/reports.controller.ts`
- `apps/backend-nest/src/services/reports/report-context.service.ts` y `reports-postgres.spec.ts`
- `apps/materio-dashboard/src/api/reports.service.ts` y `reports.service.test.ts`
- `apps/materio-dashboard/src/hooks/reports/useReportDraft.ts` y `useReportDraft.test.ts`
- `apps/materio-dashboard/src/views/reports/ReportPage.tsx`
- `apps/materio-dashboard/test/report-presentation-browser.cjs` y `test/report-presentation-browser/main.tsx`
- `docs/reports/REPORT-ERROR-FIX.md`

## Pruebas

- Antes de la corrección fallaron las reproducciones del contexto 409 en el hook, del cambio de matrícula en Edge y de los dos casos PostgreSQL de diagnóstico y concurrencia del catálogo. En la ejecución inicial de Edge, los cuatro archivos y el ZIP se habían descargado antes de fallar el cambio de matrícula.
- Después de la corrección aprobaron 42 pruebas focalizadas de frontend y 38 de backend. Estas incluyeron Reports con API real en Edge, generación OOXML y regresiones de enlaces del informe.
- Compilación de NestJS y `reports:check-assets` aprobados. El verificador abrió las plantillas compiladas, cotejó hashes y validó 28, 11, 12 y 42 marcadores en rotulado, carta, DSA e informe final, respectivamente.
- TypeScript y ESLint del frontend aprobados.
- Compilación de producción de Next.js aprobada en un directorio limpio con configuración temporal, retirada al terminar. Generó las 36 páginas.
- ESLint y Prettier focalizados y `git diff --check` aprobados.

## Limitaciones

La evidencia HTTP corresponde a datos sintéticos y a PostgreSQL local. El tamaño de contrato y la ausencia de plantilla se reprodujeron mediante fallos controlados. La carga real admisible depende del volumen y estructura de cada informe.

**Veredicto. IMPLEMENTADO Y VERIFICADO.** Quedaron comprobados el guardado persistente, las cuatro descargas individuales y el ZIP.
