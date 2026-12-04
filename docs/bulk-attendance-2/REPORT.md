# FIX BULK-ATTENDANCE-2 — Importación de asistencia histórica

Fecha: 26/11/2026. Rama: `dev`.

## 1. Ubicación exacta del rechazo

Había dos controles que impedían crear sesiones históricas:

- `apps/backend-nest/src/services/attendances/attendance-import.service.ts`, método `plan`: `allowCreate` exigía `date >= today`; además devolvía «No se pueden crear sesiones con fecha pasada».
- `apps/backend-nest/src/services/attendances/attendances.service.ts`, método privado `createSessionRecord`: rechazaba `dto.date < today` con `SESSION_DATE_PAST`. `createImportedManualSession` delegaba en ese método sin distinguir la operación masiva.

Las ubicaciones actuales son `plan`, alrededor de las líneas 135–148, y `createSessionRecord`, líneas 1006–1030. El rechazo ordinario sigue presente en la línea 1030.

## 2. Causa raíz y auditoría

La importación reutilizaba la política temporal de creación ordinaria, aunque sus fechas son días académicos históricos. La vista previa descartaba la opción antes de confirmar y el dominio también la rechazaba al escribir.

Se revisaron AGENTS.md, rama, estado staged/unstaged/untracked, servicios, parser, DTO, endpoints, permisos, modelos y pruebas. Existían cambios staged de ATT-TOPIC-1 y `.gitignore`; se preservaron sin modificar el índice. Los cambios nuevos sobre archivos ya staged quedan como diferencias adicionales unstaged.

El parser Excel `parseWorkbookDate` ya acepta fechas históricas, tanto celdas de fecha Excel como texto dd/mm/aaaa. Entrega una fecha de calendario YYYY-MM-DD. `AttendanceImportDialog` no impone `minDate`, `disablePast` ni otro mínimo basado en hoy. No fue necesario modificar frontend, parser compartido o DTO públicos.

## 3. Archivos modificados en este fix

1. `apps/backend-nest/src/common/utils/attendance-import-period.ts` — nuevo validador del período, exclusivo de importación de asistencia.
2. `apps/backend-nest/src/common/utils/attendance-import-period.spec.ts` — pruebas de límites, fechas inválidas y configuración incompleta.
3. `apps/backend-nest/src/services/attendances/attendance-import.service.ts` — autorización contextual, planificación académica, advertencia de fechas históricas y contexto de operación al crear.
4. `apps/backend-nest/src/services/attendances/attendances.service.ts` — excepción interna acotada a la operación masiva en curso.
5. `apps/backend-nest/src/services/attendances/attendance-import.integration.spec.ts` — PostgreSQL aislado, importación histórica, permisos, preservación de tema y regresión de endpoints ordinarios.
6. `apps/backend-nest/src/services/attendances/attendance-geolocation-compatibility.spec.ts` — expectativa exacta de creación actualizada para incluir el `topic: null` ya existente en ATT-TOPIC-1.

Este informe es un artefacto local bajo `/docs`, directorio ignorado por la configuración existente. No se cambió `.gitignore` para incorporarlo ni se prepararon archivos para commit.

## 4. Mecanismo de excepción

Se conserva el método interno `createImportedManualSession`, ahora con contexto de `BulkOperation` recibido exclusivamente desde el callback de `executeReady`.

Para omitir solamente el límite mínimo «hoy», el dominio exige:

- transacción activa;
- operación de tipo `ATTENDANCE_IMPORT`, en estado `IMPORTING`;
- matrícula, materia y semestre coincidentes con la operación;
- modo MANUAL;
- operación persistida en ese estado y perteneciente al usuario autenticado;
- fecha válida y comprendida en el período oficial del semestre.

No se añade un endpoint ni un parámetro público para eludir validaciones. Los DTO y endpoints ordinarios no pueden suministrar este contexto de servidor. Se conserva `SESSION_DATE_PAST` para creación normal de MANUAL, GEOLOCATION, QR y GEOLOCATION_QR; se prueba también el intento HTTP de enviar `ignoreDateValidation: true`.

## 5. Permisos y contexto académico

Se reutilizan permisos existentes, sin nuevas concesiones:

- `attendance.save` en controller y servicio;
- `attendance.session.get-by-enrollment`;
- `enrollment.get-students-by-enrollment`;
- `attendance.session.create` cuando falta una sesión.

Se conserva la comprobación de identidad y matrícula ASSISTANT activa y propia. El flujo de importación comprueba además usuario y materia activos y relación con semestre. Las decisiones se revalidan al confirmar. Un estudiante o un auxiliar ajeno no puede usar el flujo para crear sesiones históricas de esa matrícula.

El permiso existente `attendance.save` sigue autorizando las modificaciones de asistencia permitidas por el módulo, con la opción explícita `updateExisting`; no se inventa un permiso de importación independiente ni se cambian concesiones existentes.

## 6. Período académico y zona horaria

El semestre dispone de `year`, período, `startDate` y `endDate`; estas últimas son columnas PostgreSQL timestamp y se consumen como Date conforme al contrato existente. Se utilizan las fechas oficiales del semestre asociado a la matrícula, no un año arbitrario ni el día actual.

El nuevo helper valida fecha real de calendario, convierte los límites oficiales al día académico en `America/La_Paz` y compara los días inclusivamente. Una fecha anterior o posterior al período se rechaza incluso si ya existe una sesión para ese día. Si faltan límites, son inválidos o están invertidos, se devuelve un error que pide revisar las fechas oficiales. No se inventan límites.

El año nominal no sustituye las fechas oficiales: un período configurado que cruce de año conserva sus límites reales. No se impone que el semestre sea el vigente para importar su propio historial, pero debe existir la matrícula y autorización académica exigida. No se modifican zonas horarias globales ni el parser compartido con otros ciclos.

## 7. Sesiones existentes

Se conserva la búsqueda por matrícula responsable y fecha, manteniendo implícitamente materia y semestre de esa matrícula. Una sola sesión compatible puede reutilizarse. Con varias candidatas se exige selección explícita. Si existe cualquier candidata, no se ofrece crear otra automáticamente.

Solo las sesiones MANUAL editables siguen siendo destinos válidos. QR, GEOLOCATION, GEOLOCATION_QR y sesiones protegidas/canceladas no se convierten ni se desbloquean. Se conservan detección de RU repetidos o ajenos, fechas duplicadas, estados inválidos, evidencia protegida y política de omitir o actualizar.

## 8. Creación histórica

Se crea una sesión MANUAL únicamente al confirmar una operación lista. Se conserva la fecha YYYY-MM-DD del Excel y la matrícula responsable; no se crean tokens, evidencia GPS, sesiones QR retroactivas ni nuevas reglas académicas.

Se conservan la transacción SERIALIZABLE, el bloqueo de operación y serialización de la matrícula, la huella de la vista previa, la revalidación y el manejo de conflictos. Dos operaciones concurrentes no pueden confirmar silenciosamente dos sesiones para la misma intención. Reconfirmar una operación completada devuelve su resultado existente.

## 9. Auditoría y fechas reales

No se retrocede ningún timestamp. Las marcas conservan `markedAt` del servidor y actor real; la operación masiva conserva `createdAt`, `startedAt`, `completedAt`, propietario, filas y metadatos con IDs y fechas de sesiones creadas o reutilizadas.

La entidad AttendanceSession existente no dispone de `createdAt` propio: no se inventó ese dato ni se añadió una columna. La procedencia y el momento real de esta importación quedan trazados mediante BulkOperations y sus referencias de sesiones, no mediante una fecha histórica falsificada en la sesión. No se crea infraestructura paralela de auditoría.

## 10. Tema de la clase y frontend

Las sesiones nuevas mantienen `topic = null` y se muestran como «Sin tema». Reimportar marcas sobre una sesión con tema no lo modifica. La prueba de integración histórica crea, edita el tema y vuelve a importar comprobando su conservación. La suite específica ATT-TOPIC-1 también se ejecutó.

El servidor incorpora en `warnings` el mensaje: «Se crearán sesiones de asistencia correspondientes a fechas anteriores. Los registros conservarán sus fechas académicas originales y quedará registrada la fecha real de importación.». El diálogo existente ya muestra esas advertencias en la vista previa previa a confirmar. No se cambian ni el Excel ni sus códigos: RU, fechas, 1 presente, 0 ausente, 2 permiso, vacío ausente.

## 11. Pruebas positivas

Se ejecutaron con PostgreSQL local desechable y datos sintéticos:

- varias fechas pasadas y varios estudiantes;
- creación MANUAL con fecha académica original;
- estados PRESENT, ABSENT, EXCUSED y vacío como ABSENT;
- reuso de sesiones históricas y omisión de marcas existentes;
- repetición de confirmación sin duplicar sesiones;
- actor y timestamps reales de operación y marcas;
- tema nulo inicial y conservación posterior;
- operación HTTP multipart y cómputo académico existentes.

## 12. Pruebas negativas

Se verificaron fechas inválidas y fuera del período, límites inclusivos y huso académico, límites ausentes/inconsistentes, cambio del semestre entre preview y confirm, falta de permisos, usuario ajeno, falta de permiso de creación, RU repetidos/ajenos, valores inválidos, columnas duplicadas, selección ambigua, sesiones QR/COMB protegidas y conflicto por edición concurrente.

Los cuatro modos ordinarios siguen rechazando fechas pasadas mediante llamada al servicio y HTTP, incluso ante un campo público que intenta omitir la validación. No se agregaron bypasses al backend ni decisiones de autorización en frontend.

## 13. Regresión y comandos ejecutados

- Backend focalizado: `pnpm --filter aux-system-uatf-backend test --runInBand attendance-import.integration attendance-import-period attendance-import-excel`: **3 suites, 48 pruebas aprobadas**.
- Backend regresión: tema PostgreSQL, ciclo de vida y HTTP, guardado, permisos, tokens QR, contratos/gate COMB, check-in y compatibilidad GEO: **224 casos finalmente aprobados**. El primer conjunto tuvo 223 aprobados y una expectativa antigua que omitía `topic: null`; se comprobó que ese campo ya existía en el índice staged, se corrigió la expectativa manteniendo la comparación exacta y se repitió la suite de compatibilidad: **15/15 aprobados**. No se modificó la implementación de tema para adaptar la prueba.
- Frontend: `pnpm --filter aux-system-uatf-frontend test`: **117 archivos, 1.004 pruebas aprobadas**.
- TypeScript: `pnpm --filter aux-system-uatf-backend exec tsc --noEmit` y equivalente frontend: aprobados.
- Lint, Prettier y build de ambas aplicaciones: aprobados con los scripts por aplicación. Después de la corrección de la expectativa se repitieron lint y formato del archivo afectado.
- `git diff --check`: aprobado.

Las pruebas PostgreSQL usan el helper que crea y verifica un clúster temporal local y no consulta la configuración de la base de la aplicación. Las migraciones de preparación se ejecutaron solamente allí. No se ejecutaron migraciones o seeders sobre NeonDB ni otra base de la aplicación.

## 14. Limitaciones

No se realizó una sesión manual en navegador real ni se importaron archivos con datos reales. La UI ya consume el contrato de advertencias y la suite frontend completa pasó, pero no se declara validación visual de ese mensaje en navegador. No se ejecutó la suite backend completa, sino las suites afectadas y de regresión especificadas.

La precisión del período autorizado depende de las fechas oficiales ya configuradas. Se rechazan límites inválidos; si los datos oficiales son erróneos pero formalmente válidos, deben corregirse mediante el procedimiento administrativo correspondiente. No se infiere un período desde el archivo ni se cambia la gestión seleccionada.

No se modifican fórmulas, importación de calificaciones, estados, evidencias o restricciones históricas de otros endpoints. En particular, este fix no redefine la política de edición ordinaria de fechas: conserva la que tenía el repositorio.

## 15. Veredicto

**Implementado y validado automáticamente:** importación de fechas históricas válidas dentro del período del semestre, con creación o reuso controlado, autorizaciones, protección de evidencia, trazabilidad real y compatibilidad con tema.

La creación ordinaria mantiene sus restricciones. No se requieren cambios de esquema para este fix. La migración staged previa de ATT-TOPIC-1 se preserva y su aplicación operativa sigue siendo independiente.

No se modificó NeonDB, no hubo despliegue, commits, pushes, instalación de dependencias ni cambios al índice staged.
