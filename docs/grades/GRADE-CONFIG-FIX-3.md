# GRADE-CONFIG-FIX-3 — Habilitación contextual de prácticas y asistencia

## Diagnóstico

El catálogo de GRADE-CONFIG-1B y FIX-2 clasifica las evaluaciones con `GradeItem`. `GradeSchemeDetail` guarda el peso de cada criterio. Las actividades guardan su participación en el promedio y su inclusión en informes. Las sesiones de asistencia pertenecen a la matrícula del auxiliar y las marcas se vinculan con la sesión y la matrícula del estudiante.

Las rutas de asistencia permitían registrar sesiones aunque el esquema careciera de un criterio de asistencia. Una ponderación de 0 % tampoco especificaba la disponibilidad de la herramienta. La pantalla del auxiliar utiliza una planilla general de calificaciones, con un criterio seleccionado, y un diálogo de gestión de actividades.

## Modelo y compatibilidad

El esquema de la matrícula del auxiliar guarda `attendanceEnabled` y `practicesEnabled`. La matrícula identifica materia, paralelo y semestre. Un esquema existente o una asignación que todavía carece de esquema conserva ambas herramientas habilitadas por defecto. La consulta de la matrícula devuelve el estado de asistencia incluso si el esquema está archivado. El registro de prácticas aplica al tipo global «Prácticas». Los criterios personalizados conservan su propio flujo de registro.

Los interruptores se guardan mediante los endpoints versionados del esquema. La auditoría existente registra los cambios de estado. Los interruptores controlan la escritura, por lo que los criterios, notas, porcentajes y marcas ya registrados conservan su significado académico, incluso después de deshabilitar una herramienta. Para retirar un criterio del cálculo se sigue usando la configuración académica vigente y sus restricciones.

## Registro e historial

- La pantalla del auxiliar deshabilita «Tomar asistencia», explica el motivo y ofrece «Ver historial de asistencia» a quien tiene el permiso correspondiente. La pantalla de asistencia abre el historial y muestra las sesiones y marcas existentes.
- La planilla mantiene visibles las notas históricas de Prácticas y deshabilita su edición cuando corresponde. La gestión de actividades también queda en modo de consulta. Los restantes criterios permanecen disponibles para registrar e importar notas.
- PostgreSQL comprueba la habilitación al insertar sesiones de asistencia, activar sesiones, registrar o modificar marcas y crear o editar actividades o notas de Prácticas. El filtro HTTP traduce esos rechazos a 409. Los permisos y controles académicos existentes se evalúan en sus rutas habituales.
- El guardado del esquema y los registros nuevos se coordinan por matrícula mediante bloqueos transaccionales. Para deshabilitar asistencia primero debe cerrarse o cancelarse cualquier sesión abierta vigente. Las sesiones históricas permanecen consultables y pueden seguir aportando a las calificaciones e informes según su configuración.

## Migración

`1796601800000-AssistantAcademicTools.ts` incorpora dos columnas booleanas con valor histórico `true` e instala las comprobaciones transaccionales. La reversión controlada rechaza perder configuraciones personalizadas. El ensayo se realiza con PostgreSQL 16 local desechable y datos sintéticos.

## Informes y guías

Los informes siguen usando sus fuentes históricas y validaciones. El informe DSA identifica como no disponible el dato de prácticas si falta el criterio, y el informe final conserva la revisión de prácticas para el anexo oficial. La disponibilidad del promedio de asistencia y del detalle se evalúa con el contrato vigente. Se conservan las plantillas DOCX, los hashes y los cálculos.

La guía de configuración pasa a versión 4 e incorpora un paso para las herramientas opcionales. La guía de calificaciones pasa a versión 3 y explica la consulta de prácticas cuando el registro está deshabilitado. Los controles de escritura deshabilitados quedan fuera de los objetivos de los recorridos.

## Verificación

La prueba de migración aplica el historial completo sobre PostgreSQL desechable, comprueba los valores históricos y ensaya el registro con ambas herramientas habilitadas, con una sola y con ambas deshabilitadas. Comprueba el rechazo de sesiones y marcas, el rechazo de actividades de Prácticas, la creación de una actividad informativa personalizada y la conservación de una nota decimal y una marca histórica.

| Verificación | Resultado |
| --- | --- |
| Suite frontend | 1.116 pruebas aprobadas en 138 archivos |
| Pruebas frontend focalizadas | 77 aprobadas, incluidas configuración, planilla, asistencia y guías |
| Suite backend | 1.015 aprobadas. Las 508 pruebas de integración que requieren variables optativas quedaron omitidas en esta ejecución |
| PostgreSQL aislado | 93 aprobadas en migraciones, asistencia combinada, planilla y auditoría |
| Auditoría focalizada | 15 aprobadas. Comprueba el cambio de habilitación en el evento versionado |
| Regresión de informes | 11 aprobadas entre informes y migraciones, con un caso optativo omitido |
| Paquete de cálculos | 2 aprobadas |
| Builds de producción, TypeScript y ESLint | Aprobados en frontend y backend |
| Prettier y `git diff --check` | Aprobados en los archivos del cambio |

## Archivos

- Backend. `grade-schemes.entity.ts`, `assistant-grade-scheme.dto.ts`, `assistant-grade-schemes.service.ts`, `evaluation-audit.ts` y `audit-event.ts` guardan y auditan los estados.
- Backend. `enrollments.service.ts`, `grades.service.ts`, `grade-matrix.dto.ts` y `grade-import.service.ts` exponen la disponibilidad y mantienen la consulta histórica. `http-exception.filter.ts` convierte las restricciones de registro a errores públicos.
- PostgreSQL. `1796601800000-AssistantAcademicTools.ts` añade columnas y comprobaciones. `migrations-audit-postgres.spec.ts`, `evaluation-audit.integration.spec.ts` y `http-exception.filter.spec.ts` cubren migración, auditoría y respuestas.
- Frontend. `AssistantGradeSchemeDialog.tsx`, `EnrollmentDetail.tsx`, `EnrollmentStudentsCard.tsx`, `ActivityManagementDialog.tsx`, `GradeManagement.tsx`, la página de asistencia y sus contratos aplican los estados. `tour-registry.ts` adapta las guías. Las pruebas del catálogo, la planilla, la vista de estudiantes y el registro de guías cubren el cambio.

## Evidencias en Edge

Se usó el build de producción de Next.js con una API local simulada y datos sintéticos. Se comprobaron escritorio, móvil de 375 px, modo claro y modo oscuro, zoom nativo al 200 % y activación del interruptor con la barra espaciadora. En las siete vistas comprobadas el ancho del documento se mantuvo dentro del área visible. La tabla del historial conservó su desplazamiento interno.

El resumen mostró «Tomar asistencia» deshabilitado. El historial conservó una sesión sintética con una marca de presencia. La planilla de Prácticas mostró la restricción y omitió el objetivo de edición. TOUR-2 terminó en siete pasos y TOUR-3 en cinco. Edge registró cero solicitudes de escritura.

- [Resumen con asistencia deshabilitada](evidencias-grade-config-fix-3/resumen-1366-100.png)
- [Configuración en móvil y modo oscuro](evidencias-grade-config-fix-3/config-375-100.png)
- [Historial de asistencia al 200 %](evidencias-grade-config-fix-3/attendance-1366-200.png)
- [Planilla de Prácticas al 200 %](evidencias-grade-config-fix-3/grades-1366-200.png)
- [TOUR-2](evidencias-grade-config-fix-3/zoom-tour-2.png), [TOUR-3](evidencias-grade-config-fix-3/zoom-tour-3.png) y [registro de la ejecución](evidencias-grade-config-fix-3/fix3-visual.json)

### Texto del historial en modo de consulta

Cuando la asistencia está deshabilitada, el historial indica «Solo puedes consultar las sesiones de asistencia registradas». Con la asistencia habilitada se conserva la indicación para revisar o ajustar. Se actualizó `AttendanceHistory.tsx`, la página de asistencia que le pasa el estado y las pruebas de ambos textos.

Edge verificó el texto nuevo y la presencia de la sesión sintética en [móvil](evidencias-grade-config-fix-3/attendance-375-100.png) y con [zoom nativo al 200 %](evidencias-grade-config-fix-3/attendance-1366-200.png). El registro de Edge confirma cero solicitudes de escritura. Pasaron el build de producción, 44 pruebas focalizadas, Prettier y `git diff --check`.

## Limitaciones y veredicto

La validación de Edge y la de PostgreSQL se ejecutaron por separado. Edge cubrió la interfaz y las guías con respuestas sintéticas. PostgreSQL cubrió la migración, los bloqueos de escritura y la preservación de registros.

FIX-3 queda implementado y validado localmente en `dev`. La migración se probó exclusivamente en PostgreSQL desechable. NeonDB, el despliegue y el historial de Git quedaron intactos.
