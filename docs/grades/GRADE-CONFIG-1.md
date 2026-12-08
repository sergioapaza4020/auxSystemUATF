# GRADE-CONFIG-1

## Diagnóstico previo

`GradeItem` es el catálogo institucional. El seed ya contiene Laboratorio y el auxiliar usa una lista de nombres permitidos. `GradeSchemeDetail` vincula cada tipo con un esquema, con porcentaje, orden y estado de archivo. `Activity` es la evaluación concreta. `Grade` conserva la nota por matrícula estudiantil y criterio, con una actividad opcional. La matrícula identifica usuario, curso (incluye paralelo) y semestre. El esquema del auxiliar pertenece a su propia matrícula.

El promedio del criterio divide la suma de notas entre las actividades activas. Las faltantes cuentan como cero. Sin actividades se usa la nota directa. Asistencias tiene cálculo propio. El resumen SQL agrupa notas y actividades, y la vista estudiantil usa el paquete compartido para reproducir el cálculo.

La edición del esquema bloquea filas y audita cambios. El retiro de criterios con datos exige desactivación explícita. Las escrituras de actividades e importaciones se coordinan por curso. Los borradores de informe guardan campos editables con versión. Las descargas derivan datos académicos del contexto vigente. Rotulado y carta usan identidad. DSA usa resumen de criterios y clases. El informe final incluye un detalle específico de prácticas y asistencia. ZIP usa los mismos mapeos que las descargas individuales.

TOUR-2 usa el diálogo del esquema y TOUR-3 usa las pantallas de notas y asistencia. Los controles de escritura de las guías se deben conservar.

## Diseño

El catálogo existente se amplía con alcance de curso y semestre. La actividad mantiene sus notas y tiene controles independientes de promedio e informe. El porcentaje sigue perteneciendo al criterio. Los datos históricos reciben valores compatibles.

## GRADE-CONFIG-1B — Continuación y cierre

### Estado recibido y correcciones

El trabajo continuó en `dev` desde `a639db2`, con árbol limpio. El commit recibido ya traía el catálogo contextual, las dos opciones de actividad, la consulta agrupada de notas, el filtrado inicial de informes y la migración. TypeScript, build backend y 88 pruebas focalizadas pasaron antes de integrar el frontend.

El catálogo contextual todavía se consumía como catálogo institucional. La vista normal del estudiante solo recorría los criterios del esquema general, incluso si la API devolvía notas de auxiliatura. La planilla y la vista individual contaban actividades informativas en sus promedios locales. El bloqueo de filas protegía la escritura del esquema, pero un formulario desactualizado podía guardar sobre una revisión más reciente. La creación de actividades podía resolver una matrícula de otro semestre si el mismo auxiliar tenía más de una matrícula en ese curso.

### Catálogo, contexto y concurrencia

- El diálogo existente consulta los tipos predefinidos y personalizados para la matrícula seleccionada. Permite crear un tipo y seleccionarlo en el esquema. Crear el tipo y guardar las ponderaciones son operaciones distintas.
- La identidad del contexto es `Course.idCourse` (incluye el paralelo) y `Semester.idSemester`. La autorización comprueba la matrícula activa del auxiliar y utiliza los permisos existentes. Dos auxiliares del mismo curso y semestre pueden reutilizar el mismo tipo en sus respectivos esquemas.
- Los nombres personalizados se normalizan con NFC, recorte, reducción de espacios y minúsculas. Las tildes distinguen tipos personalizados. Las variantes históricas del catálogo predefinido se reservan con las reglas previas.
- La verificación de duplicados se ejecuta en la transacción. Un índice parcial único protege curso, semestre y nombre normalizado. Un disparador impide asociar un tipo contextual con un esquema ajeno, incluido un esquema institucional sin matrícula de auxiliar.
- El PUT de configuración exige `expectedUpdatedAt`, tomado de `updatedAt`. El servidor comprueba la versión bajo el bloqueo de la fila y devuelve 409 ante una revisión obsoleta. El diálogo ofrece recargar tras un conflicto. La creación de tipo y los cambios de esquema y actividad usan la auditoría existente.

### Actividades, notas e informes

- `Activity` conserva los mismos registros de `Grade`, permisos y validaciones numéricas. El formulario ofrece controles independientes de promedio e informe. Los valores iniciales son verdaderos, también para los registros históricos.
- Los cálculos agrupan solo las actividades activas que participan, tanto para la suma como para el denominador. El cálculo compartido mantiene la semántica de ceros, notas faltantes y decimales. Un criterio con actividades exclusivamente informativas necesita 0 %. El esquema conserva la suma de 100 % y el auxiliar ajusta los porcentajes. El cambio de participación se bloquea si el criterio ya tiene notas. Cambiar la selección de informes sigue disponible con notas y queda auditado.
- La planilla permite registrar notas informativas. El estudiante puede consultar las notas devueltas para su matrícula, incluidas las de esquemas de auxiliatura cuando el curso todavía carece de esquema general. Las notas informativas llevan la etiqueta «No cuenta para el promedio». El resultado institucional conserva su cálculo.
- El detalle de prácticas usa las actividades elegibles para informes. La tabla de resultados ponderados usa criterios con porcentaje positivo y los totales oficiales conservan el cálculo académico completo. Identidad, clases, asistencia y campos obligatorios siguen los contratos de cada plantilla. Rotulado y carta conservan sus datos de presentación. Las descargas individuales y ZIP comparten el mapeo. Las descargas derivan actividades de la configuración vigente y el borrador mantiene campos, versión y contexto.
- Las guías de configuración, registro e informes subieron a la versión 2. Conservan sus anclajes y el mecanismo de persistencia por usuario y versión. Los controles de escritura del diálogo quedan protegidos durante la guía.

### Migración y compatibilidad

`1796601600000-GradeConfiguration.ts` conserva identificadores y relaciones históricas, agrega el alcance con claves foráneas, conserva la unicidad institucional previa y agrega la unicidad contextual. Inserta Laboratorio cuando falta. Las dos columnas de actividad son obligatorias y tienen valor inicial verdadero. La reversión conserva la fila global de Laboratorio y se rechaza si encuentra tipos contextuales o valores de actividad distintos de los históricos. La prueba de reversión invoca TypeORM en el clúster desechable. El comando operativo de reversión del repositorio conserva su lista de migraciones revisadas.

### Alcance conservado

El catálogo contextual permite consulta, creación y reutilización. El retiro de criterios sigue usando el archivo existente, con historial. El anexo oficial de actividades corresponde a Prácticas. Otros tipos siguen disponibles para registrar notas y, cuando tienen ponderación, para el resumen académico. La visualización de notas de auxiliatura presenta las notas propias por actividad y conserva separado el resultado del esquema general.

### Verificación y evidencias

| Comprobación | Resultado |
| --- | --- |
| Frontend focalizado, incluidas guías, planilla, diálogo y vista estudiantil | 73 pruebas aprobadas en 11 archivos |
| Frontend completo | 1.113 pruebas aprobadas en 138 archivos |
| Backend focalizado de contratos, actividades, cálculos y plantillas | 107 pruebas aprobadas en 5 suites |
| Backend completo con PostgreSQL 16 local | 1.521 pruebas aprobadas y 4 omitidas en 138 suites. La prueba de navegador, optativa en esta corrida, se ejecutó por separado |
| Integración final de auditoría y contexto | 15 pruebas aprobadas tras añadir un escenario de dos auxiliares que crean conjuntamente un tipo y de una actividad informativa vinculada a ese tipo en otro semestre |
| Paquete `@repo/grade-calculations` | 2 pruebas aprobadas |
| Migraciones en PostgreSQL 16 | La auditoría de esquema vacío coincide con los metadatos. Una nota histórica sintética de 92,50 conservó su valor tras aplicar, revertir y reaplicar la migración. La reversión rechazó una actividad ya configurada |
| Informes en PostgreSQL y Edge | 8 pruebas aprobadas. Se verificaron cuatro combinaciones de promedio e informe, datos de borrador, contexto, DOCX individuales y ZIP |
| TypeScript, ESLint, Prettier y builds | Aprobados para ambas aplicaciones |
| `reports:check-assets` | Verificó los marcadores y la integridad de las cuatro plantillas oficiales |
| `git diff --check` | Aprobado |

En las pruebas de informes, dos prácticas con cero y una actividad ponderada de 90 produjeron un resultado de criterio de 30 y un aporte de 6. La actividad informativa de 85 quedó en el detalle del informe. La actividad informativa excluida de ambos usos y la actividad ponderada excluida del informe quedaron fuera del detalle. Las descargas de prueba, las capturas a 1366 px en claro y 375 px en oscuro y el registro HTTP quedaron en `node_modules/.cache/grade-config/report-documents/`. La vista de notas del estudiante también tiene pruebas de renderizado en claro y oscuro. Las comprobaciones de navegador de esta corrida correspondieron a la pantalla de informes.

Las migraciones y las pruebas con escritura se limitaron a clústeres sintéticos en localhost. El árbol mantiene los cambios de implementación y pruebas en `dev`.

### Archivos modificados

- `apps/backend-nest/src/common/utils/assistant-grade-items.ts`
- `apps/backend-nest/src/database/migrations-audit-postgres.spec.ts`
- `apps/backend-nest/src/database/migrations/1796601600000-GradeConfiguration.ts`
- `apps/backend-nest/src/dtos/assistant-grade-schemes/assistant-grade-scheme.dto.ts`
- `apps/backend-nest/src/dtos/grades/grade-matrix.dto.ts`
- `apps/backend-nest/src/services/activities/activities.service.spec.ts`
- `apps/backend-nest/src/services/activities/activities.service.ts`
- `apps/backend-nest/src/services/attendances/attendance-permission-contract.spec.ts`
- `apps/backend-nest/src/services/grade-schemes/assistant-grade-schemes.service.ts`
- `apps/backend-nest/src/services/grade-schemes/evaluation-audit.integration.spec.ts`
- `apps/backend-nest/src/services/grades/grades.service.ts`
- `apps/backend-nest/src/services/reports/report-document-mapper.ts`
- `apps/backend-nest/src/services/reports/report-review.ts`
- `apps/backend-nest/src/services/reports/reports-postgres.spec.ts`
- `apps/materio-dashboard/src/api/activities.service.ts`
- `apps/materio-dashboard/src/api/assistant-grade-schemes.service.ts`
- `apps/materio-dashboard/src/app/dashboard/enrollments/[idEnrollment]/(overview)/page.test.tsx`
- `apps/materio-dashboard/src/app/dashboard/enrollments/[idEnrollment]/(overview)/page.tsx`
- `apps/materio-dashboard/src/components/tours/report-tour.test.ts`
- `apps/materio-dashboard/src/components/tours/tour-registry.ts`
- `apps/materio-dashboard/src/components/tours/tours.test.ts`
- `apps/materio-dashboard/src/hooks/grade-items/useGradeItems.ts`
- `apps/materio-dashboard/src/interfaces/activities/activity.interface.ts`
- `apps/materio-dashboard/src/interfaces/grade-items/grade-item.interface.ts`
- `apps/materio-dashboard/src/interfaces/grade-schemes/assistant-grade-scheme.interface.ts`
- `apps/materio-dashboard/src/interfaces/grades/grade-matrix.interface.ts`
- `apps/materio-dashboard/src/utils/activities-average.ts`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityForm.test.ts`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityForm.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityFormDialog.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/AssistantGradeSchemeDialog.test.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/AssistantGradeSchemeDialog.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/EnrollmentDetail.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grade-management/GradeManagement.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grade-management/GradePlanTable.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grades-card/ActivitiesGradeSection.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grades-card/StudentEnrollmentView.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grades-card/StudentGradesView.test.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/grades-card/StudentGradesView.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/student-record/AcademicCriteria.tsx`
- `apps/materio-dashboard/test/report-presentation-browser.cjs`
- `apps/materio-dashboard/test/report-presentation-browser/session.ts`
- `docs/grades/GRADE-CONFIG-1.md`
- `packages/grade-calculations/assistant-grade-items.d.ts`
- `packages/grade-calculations/assistant-grade-items.js`
- `packages/grade-calculations/index.test.js`
- `packages/grade-calculations/package.json`

### Veredicto

Implementación verificada en `dev` con datos sintéticos. El catálogo contextual admite actividades propias, la nota numérica informativa se registra y consulta, y las dos opciones de actividad conservan efectos independientes. La migración se verificó con datos previos y las descargas conservaron la integridad de los documentos oficiales. Los cambios quedan disponibles en el árbol de trabajo.
