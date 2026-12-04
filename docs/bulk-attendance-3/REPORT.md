# FIX BULK-ATTENDANCE-3 — Destinos automáticos de importación

Fecha: 26/11/2026. Rama: `dev`.

## 1. Auditoría y ubicación del selector

Se leyeron AGENTS.md, rama y estado de Git antes de modificar. Se preservan los cambios staged de ATT-TOPIC-1 y los cambios unstaged/untracked de BULK-ATTENDANCE-2, sin modificar el índice.

El control estaba en `apps/materio-dashboard/src/views/attendance/AttendanceImportDialog.tsx`, dentro de `preview.columns.map`. Era un TextField select por fecha con un único destino «Crear sesión de asistencia manual» cuando no había sesiones. Aunque no ofrecía QR como modalidad nueva, exigía una decisión redundante. El backend `AttendanceImportService.plan` solo consideraba crear cuando recibía `sessionId: 'create'`.

Se revisaron DTO, API, búsqueda de candidatas, permisos, helper del período de BULK-ATTENDANCE-2, método interno de creación MANUAL, transacciones, tema y pruebas. No existía un campo para introducir tema en el diálogo de importación; no se elimina ni se añade uno.

## 2. Archivos modificados por este fix

- `apps/backend-nest/src/services/attendances/attendance-import.service.ts`: planificación automática y proyección autorizada de tema/horario de candidatas.
- `apps/backend-nest/src/dtos/attendances/attendance-import.dto.ts`: rechazo explícito de opciones ajenas al contrato, incluida modalidad.
- `apps/backend-nest/src/services/attendances/attendance-import.integration.spec.ts`: confirmación sin selección de creación, fechas históricas, tema y rechazo de modalidad mediante HTTP.
- `apps/materio-dashboard/src/interfaces/attendances/attendance-import.interface.ts`: tema y horario opcionales en candidatas para compatibilidad de respuestas.
- `apps/materio-dashboard/src/views/attendance/AttendanceImportDialog.tsx`: presentación informativa y selector exclusivamente para múltiples candidatas.
- `apps/materio-dashboard/src/views/attendance/AttendanceImportSessionTarget.test.tsx`: nuevo conjunto de pruebas de presentación y selección.

No se modifican en este fix entidades, migraciones, endpoints ordinarios, servicios de calificaciones ni los cambios anteriores de creación histórica y tema. Las diferencias de esos archivos que ya existían al comenzar se preservan.

Este informe es local, bajo `/docs`, directorio ignorado por la configuración existente de Git.

## 3. Nueva sesión MANUAL automática

Si no hay candidatas y la fecha y los permisos permiten crear, el backend marca la columna `create: true` sin exigir `choices`. Se mantiene compatibilidad con clientes anteriores que envían `sessionId: 'create'`. Esa opción nunca permite crear otra sesión cuando ya existe una candidata.

La vista previa no crea sesiones ni marcas. Solo prepara la operación masiva. La confirmación existente crea mediante `createImportedManualSession`, que fija MANUAL en servidor y exige operación ATTENDANCE_IMPORT en curso y transacción válida. No hay una modalidad seleccionable ni un parámetro que permita crear QR/GEO/COMB.

El parser de opciones admite únicamente `choices` y `updateExisting`; cada decisión admite solo `column` y `sessionId`. Un campo `mode`, incluso MANUAL, se rechaza como fuera del contrato. La modalidad se determina internamente. Se conserva el formato del Excel y omitir registros existentes por defecto.

## 4. Sesión existente e incompatible

Con una sola candidata compatible, el backend mantiene la reutilización inequívoca; la UI muestra fecha, ID, modalidad real, estado y tema como información. No cambia su modo.

Las candidatas QR, GEOLOCATION, GEOLOCATION_QR o protegidas siguen bloqueadas por las reglas existentes. La UI muestra el conflicto y no ofrece crear otra sesión para eludirlo. El backend mantiene `allowCreate: false` cuando hay candidatas. Permisos, evidencia y estados se revalidan al confirmar.

## 5. Múltiples sesiones

Se conserva la selección explícita cuando existen varias candidatas y alguna es editable. Las opciones muestran ID, modalidad, estado y horario en America/La_Paz cuando existe. Las candidatas protegidas están deshabilitadas. Si todas están protegidas, se muestra conflicto sin un selector inutilizable.

No se elige arbitrariamente la primera sesión. La selección sigue siendo por ID. La confirmación conserva la huella de la vista previa, bloqueo/serialización del contexto y transacción existentes, evitando duplicar sesiones ante operaciones concurrentes o repetidas.

## 6. Fechas históricas

Se conserva íntegramente la excepción de BULK-ATTENDANCE-2: fecha de calendario válida, dentro del inicio/fin oficiales del semestre asociado a la matrícula, sin utilizar hoy como mínimo del flujo masivo. Los límites inexistentes o inconsistentes producen error.

La advertencia de creación histórica y las advertencias de actualización/vacíos siguen visibles. La creación ordinaria de sesiones conserva el rechazo de fechas pasadas. La procedencia y timestamps reales siguen registrados en BulkOperations y las marcas; no se falsifican fechas de creación.

## 7. Tema de la clase

Las sesiones nuevas se muestran con «Sin tema» y se crean con `topic = null`. El tema puede editarse después mediante el flujo de ATT-TOPIC-1.

Las candidatas existentes incluyen `topic`, `startsAt` y `endsAt` como ampliación de respuesta. La UI presenta el tema real de la sesión seleccionada. Antes de resolver varias candidatas pide seleccionar una sesión para consultar su tema; no inventa un valor. No se sustituye ni se borra el tema al importar marcas.

## 8. Pruebas y calidad

- Backend focalizado: `attendance-import.integration`, `attendance-import-period`, `attendance-import-excel`: **52 pruebas aprobadas en 3 suites**, usando PostgreSQL local desechable cuando corresponde. Incluyen creación automática, reuso, tema, período académico, permisos, ambigüedad, QR/COMB protegidos, estados Excel, concurrencia y rechazo de fechas pasadas en endpoints ordinarios.
- Se modificó posteriormente el caso HTTP positivo para enviar `choices: []`, comprobando también el endpoint sin selección explícita de creación; se repitió la suite de integración: **19/19 pruebas aprobadas, suite con salida correcta**. Un intento intermedio pasó los casos pero falló al eliminar temporales por bloqueo de Windows; la repetición en un directorio temporal nuevo terminó correctamente, sin modificar el helper para ocultar el fallo.
- Frontend focalizado: **6 pruebas aprobadas en 2 archivos**, de presentación/destinos y API de importación. Comprueban ausencia de selector para nuevas o inequívocas, tema, selección múltiple por ID y destinos protegidos.
- Regresión frontend de vistas y hooks de asistencia, API de importación de asistencia y API de importación de calificaciones: **27 archivos, 331 pruebas aprobadas**.
- TypeScript frontend/backend, lint, formato y builds de producción de ambas aplicaciones: aprobados. El primer TypeScript frontend coincidió con la regeneración de `.next/types` del build y encontró un archivo generado temporalmente ausente; se repitió tras terminar la compilación y pasó. No se alteró tsconfig ni se omitió la comprobación.
- `git diff --check`: aprobado. No se ejecutaron suites completas adicionales; los resultados indicados corresponden a las comprobaciones realizadas para esta tarea.

No se ejecutan migraciones sobre la aplicación. La preparación automática de los tests usa exclusivamente el clúster PostgreSQL temporal y sintético del helper existente; no utiliza NeonDB.

## 9. Veredicto y límites

La importación resuelve automáticamente sesiones MANUAL faltantes y mantiene la selección solamente cuando existen varias candidatas reales. Se conservan permisos, período académico, protección, tema, Excel y confirmación transaccional.

No se realizó validación visual en navegador real; las comprobaciones de presentación usan renderizado estático y componentes MUI. No se declara despliegue ni disponibilidad en producción. Los clientes y backend deben actualizarse de forma coordinada; una vista previa previa al cambio puede requerir regenerarse por la ampliación de su huella de candidatas.

No se modificó NeonDB, no se desplegó, no se instalaron dependencias, no se hicieron commits/pushes ni se cambió el índice staged.
