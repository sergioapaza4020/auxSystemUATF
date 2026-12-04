# AUDIT-2B.3 — Auditoría de reglas de evaluación

## 1. Resumen ejecutivo

Actividades, ítems de calificación, esquemas y asignaciones registran sus cambios mediante AuditService en el mismo commit que la mutación. Un evento de esquema contiene sus criterios, pesos y estados. Las calificaciones calculadas no se instrumentan como escrituras.

## 2. Estado inicial

Rama dev en 5bf8eaa con índice limpio. Se preservaron la modificación local previa de .gitignore, los informes y el código local de AUDIT-2A, 2B.1 y 2B.2. La regla local preexistente permite que Git vea docs. Se revisaron AGENTS.md y los cuatro informes de referencia.

## 3. Inventario de escritores

| Rutas bajo /api | Escritor | Permisos | Cambio y frontera actual |
|---|---|---|---|
| POST /activities/course/:idCourse, PUT /activities/:idActivity, DELETE /activities/:idActivity, PATCH /activities/reactivate/:idActivity | ActivitiesController → ActivitiesService create/update/delete/reactivate | activity.create/update/delete/reactivate | Activity y coordinación del curso. Manager del servicio o del importador. |
| Confirmación masiva de notas con columnas nuevas | GradeImportService → ActivitiesService.create y GradesService.saveBulk | Permisos existentes de importación y creación de actividad | Manager SERIALIZABLE de BulkOperation. El escritor de Activity emite la evidencia de actividad. |
| POST /grade-items, PATCH /grade-items/:idGradeItem, DELETE /grade-items/:idGradeSchemeItem, PATCH /grade-items/reactivate/:idGradeSchemeItem | GradeItemsController → GradeItemsService | grade-item.create/update/delete/reactivate | Catálogo GradeItem, baja por isActive, conserva referencias. |
| POST /grade-schemes, PUT /grade-schemes/update/:idGradeScheme, DELETE /grade-schemes/:idGradeScheme, PATCH /grade-schemes/reactivate/:idGradeScheme | GradeSchemesController → GradeSchemesService | grade-scheme.create/update/delete/reactivate | Esquema y detalles en TX común. Baja por isActive. |
| POST /grade-schemes/course/:idCourse | GradeSchemesController → GradeSchemesService.createForAssistant | grade-scheme.create y matrícula activa del auxiliar | Crea esquema general, detalles y vínculo Course. Todo comparte TX. |
| POST /assistant-grade-schemes/course/:idCourse, PUT o DELETE /assistant-grade-schemes/:idAssistantGradeScheme, PATCH /assistant-grade-schemes/reactivate/:idAssistantGradeScheme | AssistantGradeSchemesController → AssistantGradeSchemesService | assistant-grade-scheme.create/update/delete/reactivate y contexto propio | GradeScheme vinculado a matrícula. Archiva o retira detalles según reglas existentes. |
| Seeders de cursos, esquemas y detalles | database/seeders | CLI operativa | Escritores alternativos fuera de cobertura. |

## 4. Activities

Proyecta nombre, fecha de publicación, vencimiento, criterio y estado. La descripción libre queda representada por un digest. Activity no tiene una escala de puntaje propia ni un cambio de criterio expuesto por el DTO de edición. Se mantiene la baja lógica y la unicidad de nombre normalizado por curso, incluso al reactivar. Se conserva el avance de versión de Course del protocolo de importación y se aplica también en baja.

## 5. GradeItem

Actor desde CurrentUser del controlador. Guarda creación, cambio de nombre, desactivación y reactivación. La entidad define nombre único, sin campo de tipo independiente. Se conserva la referencia de esquemas existentes al ítem, incluido cuando está inactivo.

## 6. GradeScheme

La creación general ahora encierra sus escrituras de cabecera y detalles en una transacción. La edición conserva el ID de cada detalle que permanece y modifica sus campos permitidos. Antes de retirar detalles en el esquema general, revisa referencias de Grade y Activity, incluidas actividades eliminadas lógicamente. Rechaza con 409 una retirada que dispararía la cascada histórica. Este cambio evita borrar calificaciones y actividades al reeditar una configuración relacionada. Los porcentajes y sus reglas de validación se mantienen.

## 7. AssistantGradeScheme

Usa la misma tabla GradeScheme con assistantEnrollment. Crea en su ámbito, edita la raíz con bloqueo y mantiene la política de archivado y preservación de historial. La baja y la reactivación son cambios de estado. Curso, semestre y matrícula auxiliar se toman de la relación persistida.

## 8. Asignación a Course

El escritor público observado solo asigna un esquema nuevo a una materia sin esquema. Lee el vínculo tras bloquear Course y conserva el conflicto cuando ya está asignado. El evento COURSE_GRADE_SCHEME identifica Course y la transición del ID de esquema. La creación del esquema y el cambio de vínculo son hechos distintos que comparten correlación. CoursesService y sus DTO no exponen cambios de este vínculo. El seeder de cursos y SQL externo quedan fuera.

## 9. Arquitectura transaccional

AuditModule se importa en ActivitiesModule, GradeItemsModule y GradeSchemesModule. Los servicios de dominio mantienen la propiedad de su transacción y envían a AuditService su manager. Imported Activity recibe el manager y el identificador durable de importación, sin un commit adicional.

## 10. Eventos registrados

ACTIVITY, GRADE_ITEM, GRADE_SCHEME y COURSE_GRADE_SCHEME. CREATE usa before null y los cambios de estado, incluida la baja lógica, se expresan como UPDATE con isActive en ambos estados. Se registra un cambio lógico por esquema con criterios. Los cambios internos de GradeSchemeDetail se representan dentro del agregado.

## 11. Proyecciones

El esquema conserva nombre, digest de descripción, estado, porcentaje del auxiliar, IDs de materias y detalles acotados con ID de detalle, ID de ítem, porcentaje, peso del permiso, orden y estado. Canoniza el arreglo por orden persistido e ID. El orden de llegada de una consulta no produce cambios falsos y un cambio de orden persistido sí queda visible. Los pesos double precision se convierten a su representación decimal sin redondeo adicional. Los nombres extensos se acotan y se conserva un digest del nombre completo.

## 12. Estado anterior y posterior

El previo se captura después del bloqueo de la raíz y, cuando se editan detalles, después del bloqueo de éstos. El posterior se consulta desde la misma transacción leyendo los registros persistidos. AuditService omite proyecciones equivalentes. Se excluyen timestamps de mantenimiento y autoría repetida de la comparación.

## 13. Atomicidad

Un error de auditoría sale del callback y revierte las escrituras de dominio. El fallo de vínculo revierte también la creación del esquema y su evidencia principal. El archivado conserva los registros académicos históricos. La transacción del importador reúne nuevas actividades, notas, evidencia y estado terminal.

## 14. Concurrencia

La secuencia de bloqueos para Activity es Course, criterio compartido, fila Activity y evidencia. La asignación toma Course antes de crear esquema y detalles. La edición de esquema toma GradeScheme y sus detalles por ID. Alta y edición de nota protegen el criterio antes de la fila de nota. Las escrituras masivas toman criterios por ID, actividades por ID y después las claves académicas de AUDIT-2B.2. La consulta de reglas de la matriz ocurre después de esperar esos bloqueos. Las transiciones de esquema bloquean el ID antes de verificar el estado mutable. Se mantiene el aislamiento existente de cada entrada.

## 15. Idempotencia

Los eventos usan unicidad de AuditService y una clave distinta por hecho. La importación conserva su OperationId para correlacionar Activity y Grade. La recuperación de COMPLETED evita repetir escrituras. Una solicitud HTTP independiente tiene una correlación propia. La ausencia de cambio se resuelve comparando proyecciones, con independencia de la identidad de la solicitud.

## 16. Privacidad

Las proyecciones excluyen cuerpos HTTP, descripciones libres en texto claro, datos de estudiantes y credenciales. El nombre es un campo de catálogo autorizado. Los IDs y fechas se validan mediante el esquema de auditoría. La proyección de esquema permite hasta 512 criterios y 128 KiB, con otros tipos limitados a 8 KiB. Una proyección que exceda esos límites revierte la operación.

## 17. Pruebas unitarias

Se ejercitaron las convenciones de orden, la precisión de pesos y el rechazo de propiedades no permitidas. Se adaptaron los fixtures de Activities, CRUD, esquema general, esquema de auxiliar y notas a la inyección de AuditService y a sus managers. Las pruebas de estado, duplicidad y autorización se conservan.

## 18. Pruebas PostgreSQL

Clúster PostgreSQL 16 desechable verificado en loopback por el helper del repositorio. Fixtures sintéticos. Se prueban creación y transición de estado, proyecciones, no-op, conservación de notas y fallo inducido al escribir AuditLog. Se prueban asignaciones concurrentes, ediciones concurrentes, edición frente a baja, reactivación frente a baja y concurrencia de actividades y criterios con calificación. Las pruebas de espera consultan pg_blocking_pids.

## 19. Regresiones y archivos

Se instrumentaron activities.service.ts, grade-items.service.ts, grade-schemes.service.ts y assistant-grade-schemes.service.ts. Se añadieron evaluation-audit.ts y evaluation-audit.integration.spec.ts. Se ajustaron audit-event.ts, controladores de alto nivel, módulos, fixtures, la pasada de correlación de GradeImportService y el orden de bloqueos de GradesService. Cursos generales, motor académico, fórmulas, permisos y frontend conservan sus contratos.

La corrida focalizada inicial aprobó 231 pruebas, con una opcional omitida. La corrida completa aprobó 1493 pruebas, omitió cuatro opcionales y registró dos límites de tiempo, en la comprobación de expiración QR durante una espera y en el render de la plantilla DSA. Las verificaciones de dominio de esa corrida pasaron. La repetición en serie de ambas suites y de la integración de reglas aprobó las 88 pruebas. La verificación final aprobó TypeScript, ESLint, Prettier y las compilaciones del backend y el worker.

## 20. Rendimiento

La evidencia del esquema se obtiene por conjuntos relacionados y no calcula promedios por estudiante. Se mide la duración total de las transacciones sintéticas de creación, cambio de pesos y edición de actividad. En la repetición focalizada, la creación de un esquema de dos criterios tomó 18 ms, el cambio de pesos 31 ms y la edición de actividad 39 ms. La prueba no aísla el tiempo del INSERT de AuditLog ni constituye una referencia de producción.

## 21. Limitaciones

El historial describe las reglas y su contexto al momento de la operación. Reconstruir resultados históricos exactos requiere versionar también insumos y fórmulas. SQL externo y seeders no están instrumentados. Los bloqueos cubren escritores de notas y reglas modificados por estas fases, sin garantizar la serialización global del catálogo. No hay deduplicación durable entre solicitudes HTTP distintas.

## 22. Riesgos para AUDIT-2B.4

Conservar la titularidad de transacción de Attendance, la evidencia especializada de asistencia combinada y el orden de bloqueo existente por sesión. Evitar duplicar eventos y distinguir diferencias efectivas de QR, geolocalización e importaciones. Proyectar solo campos de asistencia autorizados.

## 23. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** La evidencia de configuración y sus cambios relacionados se escriben en las transacciones instrumentadas. Las verificaciones PostgreSQL se limitaron a clústeres locales desechables. No hubo cambios en NeonDB real, despliegues, commits ni pushes.
