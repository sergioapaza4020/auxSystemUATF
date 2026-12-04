# REPORT-5 — Informe Final de Auxiliatura

## Implementación

- La descarga se incorpora a `GET /api/reports/contexts/:idEnrollment/documents/final` con el permiso existente `enrollment.get-students-by-enrollment`. La generación comprueba matrícula propia, contexto y versión del borrador; responde como DOCX adjunto con `Cache-Control: no-store` y nombre saneado.
- Se utiliza la plantilla oficial existente `apps/backend-nest/src/core/reports/templates/informe-final-auxiliatura.docx`. Su hash y catálogo de marcadores no se modificaron. La salida se genera en memoria mediante `ReportDocumentService` y `DocumentTemplateService`.
- El mapeador toma carrera, docente, horarios, comunicación, plataforma y suspensiones del borrador; identidad, materia, grupo y gestión del contexto académico; criterios y notas del cálculo compartido de calificaciones; temas y actividades desde las sesiones.
- La tabla del anexo 3 usa únicamente actividades activas cuyo criterio está clasificado por el catálogo compartido como «Prácticas». Se organiza como matriz con Nro., C.I. y R.U., una columna por práctica y columnas de porcentaje y puntaje ponderado configurado. Conserva el cero registrado y diferencia la nota ausente como «Pendiente».
- La tabla del anexo 4 se organiza como matriz con los mismos estudiantes e identificadores, una columna por sesión computable y un símbolo para Presente, Ausente, Permiso y Sin registro. Las fechas son verticales; las sesiones de una misma fecha permanecen separadas. El porcentaje del informe usa únicamente las sesiones seleccionadas en el borrador y las reglas académicas compartidas; si falta algún registro seleccionado, el porcentaje queda pendiente. No se escriben ni recalculan datos oficiales de asistencia.
- El detalle de clases usa fecha, tema y actividad reales. Los datos ausentes se presentan como «Sin tema» o «Sin actividad» y se muestran como pendientes opcionales en la revisión. Una clase desmarcada conserva la aclaración del informe sin cambiar sus marcas oficiales.
- Los horarios utilizan las dos franjas guardadas; se permiten dos en el mismo día cuando son consecutivas o no se superponen. La redacción incluye ambientes configurados. Comunicación, plataforma y suspensiones se omiten si están vacías.
- La interfaz añade la tarjeta de descarga al flujo existente. Antes de descargar invoca el guardado unificado y espera la versión confirmada, igual que las otras descargas.

## Plantilla y límites documentales

La plantilla contiene narrativa fija que afirma acuerdos de ponderación y describe circunstancias sobre asistencia, modalidad y suspensiones. El sistema no puede corroborar esas afirmaciones; se mantienen porque pertenecen al documento institucional y la sección de revisión advierte que deben revisarse manualmente.

El Anexo 1 (enunciados) y el Anexo 2 (solucionarios) conservan sus títulos, pero el sistema no almacena esos documentos. No se inventa ni adjunta contenido y la interfaz los identifica como pendientes de completar en Word. Si no existe un criterio clasificado como «Prácticas», el Anexo 3 queda como información no automatizable y no se clasifican actividades por sus nombres. El anexo de asistencia se genera desde registros disponibles; una ausencia de registro se representa como «Sin registro» y no como ausencia.

## Verificación

**IMPLEMENTADO Y VERIFICADO:** `document-template.service.spec.ts` pasó (11 pruebas). La prueba HTTP con PostgreSQL temporal pasó (7 pruebas; 1 prueba de navegador quedó omitida porque no se configuró su entorno). Incluye generación final autenticada, cabeceras, contenido DOCX, tablas de prácticas y asistencias, denegación de acceso y conservación de borrador, notas y asistencias. La prueba frontend focalizada `reports.service.test.ts` pasó (5 pruebas).

**IMPLEMENTADO Y VERIFICADO:** build backend, lint backend, lint frontend y TypeScript frontend (`tsc --noEmit`). `git diff --check` y Prettier de los archivos TypeScript modificados se ejecutaron al cierre.

**PARCIAL:** la suite frontend completa terminó con 122 archivos y 1.026 pruebas aprobadas; fallaron 4 expectativas en `AttendanceTopicDialog.test.tsx`, que esperan una llamada de dos argumentos y reciben el tercer argumento opcional `activity = null`. Ese formulario y sus pruebas ya tenían cambios locales y no se modificaron en REPORT-5. El test focalizado del servicio de informes pasó.

**BLOQUEADO en este entorno:** el build normal de Next.js falla al crear `.next/server/app/api/auth` con `EPERM`, incluso sin procesos Node activos. Un segundo intento con salida temporal aislada también falla al crear directorios de compilación; además, el entorno no puede resolver `fonts.googleapis.com` (`ENOTFOUND`). La configuración temporal de `distDir` fue restaurada y no quedó como cambio del proyecto.

**PENDIENTE de verificación visual:** no se encontró Microsoft Word ni LibreOffice/soffice disponible. Se validó estructuralmente el DOCX recibido por HTTP con JSZip y CRC, pero no se declara inspección visual.

## REPORT-5-TABLES-FIX

- Las fechas de prácticas provienen de `Activity.dueDate`, que la interfaz académica etiqueta como «Entrega» o «Fecha límite». No existe una fecha de realización en ese modelo; por eso la tabla no presenta la fecha límite como fecha de publicación o de realización. `publicationDate` es un dato distinto.
- El puntaje máximo de la columna de prácticas/asistencias se obtiene de `GradeScheme` y `assistantPercentage`; no se fijan escalas como 60, 40, 6 o 4 puntos. El porcentaje de prácticas y el puntaje ponderado proceden del resultado compartido de calificaciones. El porcentaje de asistencia reutiliza `attendanceSummary` con el peso de permisos configurado, limitado a las sesiones computables seleccionadas para el informe, y `weightedScore` para la ponderación. El dato faltante no se convierte en ausencia ni en cero.
- La fórmula operativa de asistencia sigue pendiente de confirmación institucional; este ajuste reutiliza la regla implementada en el sistema y no la declara institucionalmente validada.
- No se genera una columna de calificación entera «redondeada»: el motor de calificaciones no contiene una regla de redondeo entero para estos anexos. Los números se muestran con hasta dos decimales; no se añade una fórmula propia.
- Cada tabla se divide en bloques de hasta ocho prácticas o sesiones cuando hace falta; cada bloque repite identificadores, resumen y encabezados. Los bordes negros, alineación centrada, filas compactas, encabezado repetido y dirección vertical se escriben en WordprocessingML. Los estados usan símbolos distintos y una leyenda que sigue siendo legible en blanco y negro.
- Los estudiantes se ordenan de forma estable por nombre y matrícula; C.I. y R.U. proceden de User y aparecen como `—` si el sistema no los tiene. Ambas matrices comparten el orden y los datos permanecen limitados al contexto autorizado.

**Verificación del ajuste:** `document-template.service.spec.ts` pasó con 13 pruebas, incluyendo identificadores, fecha de entrega, cero registrado, nota pendiente, sesiones repetidas en una fecha, estados diferenciados, columnas verticales y división en bloques. TypeScript backend pasó. `reports-postgres.spec.ts` pasó con PostgreSQL temporal aislado (7 pruebas; 1 prueba de navegador omitida por falta de entorno), incluida la descarga HTTP DOCX; el primer intento restringido de `initdb.exe` falló por el acceso al directorio temporal y el reintento autorizado localmente sí completó. `git diff --check` pasó. La inspección visual de las nuevas tablas continúa pendiente porque no hay Word ni LibreOffice/soffice disponible.
