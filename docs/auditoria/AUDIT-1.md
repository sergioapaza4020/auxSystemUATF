# AUDIT-1 — SIGAD UATF

## 1. Resumen ejecutivo

**Revisión estática del 30 de noviembre de 2026 · rama dev · 5bf8eaa.** Git informó `## dev...origin/dev`, sin cambios staged, unstaged ni untracked. Se leyó `AGENTS.md` y se buscó el mismo archivo en subdirectorios.

La auditoría centralizada es viable. Las mutaciones críticas y su evidencia deben compartir el mismo `EntityManager` y commit. El modo combinado de asistencia ya demuestra el patrón y tiene una prueba de rollback cuando falla la inserción de evidencia. Los riesgos principales son capturar estados previos incorrectos bajo concurrencia, duplicar evidencia del modo combinado, perder la atribución en workers y confundir una importación parcialmente aplicada con una revertida.

## 2. Arquitectura actual

- `package.json`, `pnpm-workspace.yaml` y `turbo.json` configuran PNPM 10.33/Turborepo con `apps/*` y `packages/*`. Paquetes compartidos: grade-calculations, password-policy, ui, eslint-config y typescript-config. Frontend en `apps/materio-dashboard` con Next.js 14, React 18 y MUI 5.18. Backend Nest con TypeORM 0.3, pg y BullMQ.
- En `apps/backend-nest/src`, `app.module.ts` registra módulos por dominio y entidades por módulo. `main.ts` configura /api, CORS, Swagger, pipe de validación, ResponseInterceptor y HttpExceptionFilter. AttendancesModule registra AttendanceRateLimitInterceptor global. JWT y PermissionsGuard son guards globales. El filtro tiene tratamiento específico para rutas QR/combinadas/historial.
- `core/config/database/database.config.ts` toma la URL del entorno y desactiva synchronize e instalación automática de extensiones. Revisar `database/run-migrations.ts` y `database/utils/migration-preflight.ts` antes de publicación. Migraciones relevantes bajo `database/migrations`: 1791547200000-UniqueActivityGrade, 1792620000000-ArchiveAssistantCriteria, 1794614460000-AttendanceCombinedPersistence, 1795536000000-RememberMeSessions y 1796140800000-AcademicReportDrafts.
- `core/guards/permissions/permissions.guard.ts` aplica OR a los permisos decorados y bypass a SUPERADMIN. JWT y sesión se resuelven en `core/strategies/jwt/jwt.strategy.ts` y servicios Auth/Sessions. Enrollments, Grades, Attendance y Reports comprueban titularidad y alcance en el dominio. Roles semilla en `database/data/roles.data.ts`: SUPERADMIN, ADMIN, STUDENT, ASSISTANT, TEACHER, DIRECTOR y DEAN. Roles académicos de Enrollment y permisos JWT son ejes distintos.
- Reutilizables: guards y actor JWT, resolución de contexto académico, cálculo compartido, validación de filas, propiedad y correlación BulkOperation, EntityManager compartido. `worker.ts` inicia un módulo independiente. Repositorios, QueryBuilder y SQL parametrizado conviven en API, worker y utilidades.

## 3. Inventario de operaciones

Rutas de evidencia relativas a `apps/backend-nest/src/`. Los nombres de clases del inventario se corresponden con archivos kebab-case en `controllers/<dominio>/` y `services/<dominio>/`. Los tests sin ruta se encuentran junto al servicio o en el controlador del dominio. HTTP omite el prefijo /api. A = actor autenticado, S = estudiante, O = iniciador/propietario autenticado, W = worker. TX = transacción explícita, M = manager de la transacción llamadora, R = escritura de repositorio sin frontera explícita desde la lectura previa. La última columna combina prueba observada, riesgo y recomendación.

### Notas, prácticas y ponderación

| Ruta y operación | Controlador → servicio | Actor, permiso y ámbito | Escritura, clave y consecuencia | Evidencia · riesgo · captura |
|---|---|---|---|---|
| POST /grades | GradesController → GradesService.create | A, grade.create, matrícula/criterio/actividad | Grade/idGrade, R save, validaciones de contexto y duplicidad | grades.service.spec.ts · crítico · alta |
| PATCH /grades/:idGrade | GradesController → GradesService.update | A, grade.update, matrícula y criterio activo | Grade/idGrade, R save, modifica score | grades.service.spec.ts · crítico · diff |
| DELETE /grades/:idGrade | GradesController → GradesService.remove | A, grade.remove, contexto de nota | Grade/idGrade, R remove físico | grades.service.spec.ts · crítico · conservar antes |
| PATCH /grades/bulk/:idEnrollment | GradesController → GradesService.saveBulk | A, grade.create y grade.update efectivos salvo bypass, matrícula auxiliar y estudiantes/actividades | Grade por matrícula/actividad, TX INSERT ON CONFLICT con RETURNING, crea/actualiza score | grade-matrix.integration.spec.ts · crítico · resumen y cambios por celda |
| POST /grades/import/:enrollmentId/:operationId/confirm | GradeImportController → GradeImportService.confirm → GradesService.saveBulk | O, grade.create y grade.update si sobrescribe, ámbito del curso | BulkOperation/id y Grade/matrícula-actividad, M de executeReady, alta o upsert | grade-import.integration.spec.ts · crítico · cambios efectivos, omitir conflictos ignorados |
| POST /activities/course/:idCourse | ActivitiesController → ActivitiesService.create | A, activity.create, materia/criterio/matrícula del auxiliar | Activity/idActivity, TX o M vía saveWithUniqueName, usa escritura de coordinación sobre Course | activities.integration.spec.ts · alto · registrar campos que gobiernan cálculo |
| PUT o DELETE /activities/:idActivity, PATCH /activities/reactivate/:idActivity | ActivitiesController → ActivitiesService.update/delete/reactivate | A, activity.update/delete/reactivate, materia propia | Activity/idActivity, TX update/reactivate, R baja lógica, cambia conjunto de prácticas elegibles | activities.integration.spec.ts · alto · criterio, estado y cambio relevante |
| POST /grade-items, PATCH /grade-items/:idGradeItem, DELETE /grade-items/:idGradeSchemeItem, PATCH /grade-items/reactivate/:idGradeSchemeItem | GradeItemsController → GradeItemsService | A, grade-item.create/update/delete/reactivate, catálogo | GradeItem/id, R, afecta definiciones referenciadas | grade-items.service.spec.ts · alto · diff de catálogo |
| POST /grade-schemes | GradeSchemesController → GradeSchemesService.create | A, grade-scheme.create, catálogo | GradeScheme y GradeSchemeDetail/id, varios save sin TX exterior común | grade-schemes.service.spec.ts · crítico · insertar esquema/detalles como unidad |
| POST /grade-schemes/course/:idCourse | GradeSchemesController → GradeSchemesService.createForAssistant | A, grade-scheme.create, materia/asignación auxiliar | GradeScheme, detalles y Course por ID, TX, crea y asigna esquema al curso | grade-schemes.service.spec.ts · crítico · incluir cambio de vínculo |
| PUT /grade-schemes/update/:idGradeScheme | GradeSchemesController → GradeSchemesService.update | A, grade-scheme.update, catálogo/cursos | GradeScheme y detalles, TX save/delete/save, reemplaza criterios sujeto a referencias | grade-schemes.service.spec.ts · crítico · diff, verificar referencias |
| DELETE /grade-schemes/:idGradeScheme, PATCH /grade-schemes/reactivate/:idGradeScheme | GradeSchemesController → GradeSchemesService.delete/reactivate | A, grade-scheme.delete/reactivate, catálogo/cursos | GradeScheme/id, R cambio de estado | grade-schemes.service.spec.ts · crítico · transición |
| POST /assistant-grade-schemes/course/:idCourse, PUT /assistant-grade-schemes/:idAssistantGradeScheme | AssistantGradeSchemesController → AssistantGradeSchemesService.create/update | A, assistant-grade-scheme.create/update, auxiliar, materia y semestre | GradeScheme y detalles/id, TX y bloqueo en edición, considera dependencias y archivo de criterios | assistant-grade-schemes.service.spec.ts · crítico · diff y contexto |
| DELETE /assistant-grade-schemes/:idAssistantGradeScheme, PATCH /assistant-grade-schemes/reactivate/:idAssistantGradeScheme | AssistantGradeSchemesController → AssistantGradeSchemesService.delete/reactivate | A, assistant-grade-scheme.delete/reactivate, asignación propia | GradeScheme/id, R save de estado | assistant-grade-schemes.service.spec.ts · crítico · transición |

Grade.score es nota persistida. La matriz, EnrollmentsService.getStudentGradeSummary y Reports calculan proyecciones usando ponderación, prácticas y asistencia. Conservar cero como valor distinto de ausencia de nota. Una nueva ponderación puede alterar resultados de muchos alumnos sin escribir Grade. Registrar el cambio causal, sus referencias y contexto. Reconstruir resultados históricos exactos exigiría versionar insumos y reglas.

### Asistencia

Abreviatura de ruta **AS** = /attendances/sessions/:idSession. AC = AttendancesController, servicio AttendancesService.

| Ruta y operación | Método de servicio | Actor, permiso y ámbito | Escritura, clave y consecuencia | Evidencia · riesgo · captura |
|---|---|---|---|---|
| POST /attendances/sessions | AC → createSession/createSessionRecord | A, attendance.session.create, asignación auxiliar/materia/periodo | AttendanceSession/id, R o TX según modo | attendance-multiple-sessions-postgres.spec.ts · alto · configuración inicial |
| PATCH AS/qr y AS/geolocation | AC → configureQr/configureGeolocation | A, attendance.session.update, sesión propia | AttendanceSession/id, TX con bloqueo, cambia configuración | attendance-qr-backend-postgres.spec.ts, attendance-geolocation-postgres.spec.ts · alto · parámetros permitidos |
| PATCH AS/activate, AS/open-now, AS/close y AS/cancel | AC → activateSession/closeSession/cancelSession | A, attendance.session.update, sesión propia | AttendanceSession/id, TX con bloqueo, cambia admisión y cómputo | attendance-session-lifecycle.spec.ts · crítico · transición |
| POST AS | AC → saveAttendances/saveCombinedAttendances | A, attendance.save, sesión/grupo propios | Attendance/sesión-matrícula, TX o M con bloqueo, guardado manual, permiso, ausencia, operación colectiva según modo | attendance-save-contract.spec.ts, attendance-combined-backend-postgres.spec.ts · crítico · diferencias y cabecera |
| POST AS/check-in | AC → checkIn | S, attendance.check-in, matrícula elegible | Attendance/sesión-matrícula, TX con bloqueo de sesión, marca geolocalizada | attendance-geolocation-postgres.spec.ts · alto · marca sin ubicación |
| POST AS/qr-check-in | AC → checkInQr/qrAttempt | S, attendance.qr.check-in, matrícula elegible | Attendance/sesión-matrícula, TX con bloqueo de sesión, marca QR | attendance-qr-backend-postgres.spec.ts · alto · marca efectiva |
| POST AS/combined-challenge y AS/combined-check-in | AC → combinedChallenge/combinedCheckIn | S, attendance.qr.check-in, sesión + estudiante | AttendanceCombinedAuthorization y Attendance, TX con bloqueo, emisión/reemplazo o consumo+marca+evidencia | attendance-combined-backend-postgres.spec.ts · crítico · referenciar historial; desafío como diagnóstico |
| PATCH AS/topic y PATCH AS | AC → updateSessionTopic/updateSession | A, attendance.session.update, sesión del auxiliar | AttendanceSession/id, TX con bloqueo en tema/actividad, R en edición general | attendance-topic-postgres.spec.ts, attendances.service.spec.ts · alto · cambio de sesión |
| DELETE AS y DELETE AS/students/:idEnrollment | AC → deleteSession/deleteAttendance | A, attendance.session.delete o attendance.delete, sesión/matrícula | AttendanceSession/id y Attendance/clave compuesta, TX hijos+sesión, R para marca individual | attendance-combined-backend-postgres.spec.ts, attendances.service.spec.ts · crítico · snapshot previo y bloqueo común |
| POST /attendances/import/:enrollmentId/:operationId/confirm | AttendanceImportController → AttendanceImportService.confirm → createImportedManualSession/saveAttendances | O, attendance.save, curso/semestre/estudiantes/fechas | BulkOperation, AttendanceSession, Attendance, M de executeReady | attendance-import.integration.spec.ts · crítico · detalle y resumen |

Una ausencia explícita tiene marca. La implícita se deriva del estado y falta de marca, por lo que cerrar una sesión puede cambiar el resultado sin escribir una fila por alumno. POST AS/qr-context resuelve el contexto. GET AS/audit consulta historial de modo combinado, con attendance.session.get-one y control del titular.


### Administración e importadores

| Ruta y operación | Controlador → servicio | Actor, permiso y ámbito | Escritura, clave y consecuencia | Evidencia · riesgo · captura |
|---|---|---|---|---|
| POST /users y PATCH /users/:idUser | UsersController → UsersService.create/update | A, user.create/update, cuenta/carrera | User/idUser, R o TX según rama, roles iniciales y posible revocación de sesiones | users.service.spec.ts · alto · estado y campos modificados |
| PATCH /users/assign-roles/:idUser | UsersController → UsersService.assignRoles | A, user.assign-roles, cuenta | User/idUser y relación roles, R save, sustituye conjunto | users.service.spec.ts · crítico · IDs añadidos y retirados |
| DELETE /users/:idUser, PATCH /users/reactivate/:idUser | UsersController → UsersService.delete/reactivate | A, user.delete/reactivate, cuenta | User/idUser y UserSession, TX baja y revocación, R reactivación | users.service.spec.ts · crítico · transición y conteo |
| POST /users/:idUser/password-reset | UserPasswordRecoveryController → PasswordRecoveryService (services/auth/password-recovery.service.ts) | A, user.reset-password, cuenta objetivo | Solicitud de recuperación, TX SQL y notificación externa; inicia restablecimiento | apps/backend-nest/AUTH-REC-1.md · crítico · registrar solicitud y consumación por separado |
| POST /roles, PATCH /roles/assign-permissions/:idRole, PUT o DELETE /roles/:idRole, PATCH /roles/reactivate/:idRole | RolesController → RolesService.create/assignPermissions/update/delete/reactivate | A, role.create/assign-permissions/update/delete/reactivate, rol global | Role/idRole y relaciones, TX update/delete, R resto, cambios efectivos de acceso y sesiones cuando aplica | roles.service.spec.ts · crítico · diff de privilegios y estado |
| POST /permissions, PATCH o DELETE /permissions/:idPermission, PATCH /permissions/reactivate/:idPermission | PermissionsController → PermissionsService.create/update/delete/reactivate | A, permission.create/update/delete/reactivate, catálogo | Permission/idPermission, TX update/delete, R resto, cambia autorización efectiva | permissions.service.spec.ts · crítico · diff y revocación correlacionada |
| POST /enrollments, PATCH o DELETE /enrollments/:idEnrollment, PATCH /enrollments/reactivate/:idEnrollment | EnrollmentsController → EnrollmentsService.create/update/delete/reactivate | A, enrollment.create/update/delete/reactivate, usuario, rol académico, curso, semestre/grupo | Enrollment/idEnrollment, TX update y R resto; asignación auxiliar, inscripción, cambios de grupo o baja lógica | enrollments.service.spec.ts · crítico · contexto anterior/nuevo |
| POST /courses, PATCH o DELETE /courses/:idCourse, PATCH /courses/reactivate/:idCourse | CoursesController → CoursesService | A, course.create/update/delete/reactivate, materia | Course/idCourse, R, catálogo/relaciones | courses.service.spec.ts · alto · vínculo y estado |
| POST /semesters, PATCH o DELETE /semesters/:idSemester, PATCH /semesters/reactivate/:idSemester | SemestersController → SemestersService | A, semester.create/update/delete/reactivate, periodo | Semester/idSemester, R, ámbito temporal | semesters.service.spec.ts · alto · rango y estado |
| POST /careers, PATCH o DELETE /careers/:idCareer, PATCH /careers/reactivate/:idCareer | CareersController → CareersService | A, career.create/update/delete/reactivate, facultad/carrera | Career/idCareer, R, agrupación y visibilidad | careers.service.spec.ts · alto · vínculo y estado |
| POST /faculties, PUT /faculties/update/:idFaculty, DELETE /faculties/:idFaculty, PATCH /faculties/reactivate/:idFaculty | FacultiesController → FacultiesService | A, faculty.create/update/delete/reactivate, facultad | Faculty/idFaculty, TX update, R estados | faculties.service.spec.ts · alto · cambios de estado/agrupación |
| POST /enrollments/import | EnrollmentImportController → EnrollmentImportService | O, enrollment.create, materia/periodo/grupo | BulkOperation e Enrollment por ID, M, inserción por lote | enrollment-import.spec.ts · crítico · resumen y matrículas creadas |
| POST /careers/:careerId/students/import | CareerStudentImportController → CareerStudentImportService | O, career.update, carrera destino | User/idUser y BulkOperation, M, actualiza carrera por lote | career-student-import.spec.ts · crítico · origen/destino |
| POST /users/import/:operationId/confirm | UsersController y servicios de importación → UserImportJobsService/UserImportProcessor, modules/worker/user-import-worker.ts | O y W, user.create, rol/operación | User/idUser, relaciones de roles y BulkOperation/filas, cola Redis, TX por lote y progreso durable | users-import.spec.ts, user-import-jobs.spec.ts, user-import-processor.spec.ts, user-import-worker.spec.ts · crítico · eventos por lote y resultado final |
| POST /users/import/preview, /grades/import/:enrollmentId/preview, /attendances/import/:enrollmentId/preview, /enrollments/import/preview y /careers/:careerId/students/import/preview | Controladores respectivos y BulkOperationsService | O, permiso de importación respectivo | BulkOperation/id y BulkOperationRow/fila, TX de staging, sin confirmación académica | suites de importación · medio · telemetría agregada |
| CLI y mantenimiento, sin HTTP | database/seeders/, database/sync-own-enrollments.ts, database/run-migrations.ts y services/attendances/attendance-authorization-maintenance.ts | operador o servicio, autorización operativa | Seed modifica datos/roles, sincronización modifica permisos, mantenimiento expira autorizaciones por TX SQL con lock asesor | seeders-postgres.spec.ts, migrations-audit-postgres.spec.ts, attendance-authorization-maintenance-postgres.spec.ts · alto si toca dominio · manifiesto administrativo |

POST /users/import es una ruta retirada que devuelve GoneException. POST /faculties construye y devuelve una entidad con repository.create sin save en FacultiesService.create; el inventario de facultades registra TX en update y R en las transiciones de estado. Verificar ese contrato antes de clasificar un alta como confirmada.

### Identidad e informes

| Ruta y operación | Controlador → servicio | Actor, permiso y ámbito | Escritura, clave y consecuencia | Evidencia · riesgo · captura |
|---|---|---|---|---|
| POST /auth/session/login y /auth/login | AuthController → AuthService.login → SessionsService | Público, cuenta conocida solo tras validar | UserSession/id, creación según transporte y política; rechazo sin sesión | auth.service.spec.ts, sessions.creation.spec.ts · alto · distinguir éxito de fallo, agregar fallos |
| POST /auth/session/refresh y /auth/refresh-access-token | AuthController → AuthService.refreshToken → SessionsService | titular validado | UserSession/id, rotación según flujo, actualización y controles de concurrencia | auth.refresh.spec.ts, auth.concurrency.spec.ts, auth-rem2-postgres.spec.ts · alto · telemetría de revocación y fallos |
| POST /auth/session/logout, POST /sessions/logout, PATCH /sessions/me/others y /sessions/me/others/:idSession | AuthController/SessionsController → AuthService.logoutSecure/SessionsService | titular, sesiones propias | UserSession, revocación de una o varias | sessions.service.spec.ts · medio · evento de seguridad acotado |
| PATCH /sessions/revoke/:idSession y /sessions/revoke-all | SessionsController → SessionsService | A, sessions.revoke-one/revoke-all, cuenta/sesiones objetivo | UserSession, save/update de revocación | sessions.controller.spec.ts, sessions.service.spec.ts · crítico · auditar cuenta y conteo, sin identificadores de sesión |
| PATCH /auth/me y /auth/me/password, POST /auth/password-recovery/request, /verify y /reset | AuthController/PasswordRecoveryController → UsersService/PasswordRecoveryService | titular o autorización de recuperación validada | User, solicitudes y sesiones, TX para cambios críticos, límites SQL; posible revocación | users.service.spec.ts y suites auth · alto · cambio consumado sin valores de credenciales |
| POST /users/me/email-change y /users/email-change/confirm, PUT/DELETE /users/me/avatar | EmailChangeController/ProfileAvatarController → EmailChangeService/ProfileAvatarService | titular o confirmación validada | User, solicitudes, sesiones y almacenamiento avatar, TX en cambio de correo y parte de avatar | avatar-storage.service.spec.ts · alto correo, medio avatar · capturar consumación, avatar diferible |
| PATCH /reports/contexts/:idEnrollment/draft | ReportsController → ReportsService.update y ReportContextService.own | A, enrollment.get-students-by-enrollment más permiso de asistencia para cambios de clase, asignación propia | AcademicReportDraft/id e identidad académica, TX con bloqueo, control de versión/contexto, inserta o actualiza JSONB | reports-postgres.spec.ts · alto · versión y campos modificados |
| GET /reports/contexts/:idEnrollment/documents/:document y /documents/all | ReportsController → ReportDocumentService | A, permiso de informes más contexto propio y permisos según documento | contexto idEnrollment y versión, generación/stream sin cambio de borrador | reports-postgres.spec.ts · alto por exposición · tipo, versión y resultado observado |
| Rechazos de informes y mutaciones seleccionadas | Guards y servicios de dominio | actor validado o desconocido | sin mutación académica; código de rechazo controlado | reports-postgres.spec.ts, attendance-permission-contract.spec.ts · alto si repetido · señal acotada |

El guardado unificado escribe las modificaciones de presentación de clases en AcademicReportDraft. AttendancesService.updateSessionTopic escribe tema y actividad canónicos de la sesión. Mantener una sola evidencia por mutación efectiva. Registrar generación y transmisión como hitos distintos si la institución los necesita. Una transmisión finalizada en servidor no acredita recepción ni lectura del DOCX. Recuérdame, transporte seguro y revocación del flujo REM-3 deben preservar el contrato existente.

## 4. Hallazgos de trazabilidad

- `entities/attendance/attendance-audit-event.entity.ts` y AttendancesService.writeAttendanceAudit registran check-in combinado y corrección combinada en la TX de dominio. `getAttendanceAudit` restringe a titular. La suite attendance-combined-backend-postgres prueba rollback por fallo de auditoría, concurrencia entre procesos y reconciliación tras perder respuesta HTTP. Integrar por referencia a la evidencia existente o unificar almacenamiento conservando ese contrato.
- Campos updatedBy/deletedBy y temporales dan atribución parcial, estados BulkOperation dan seguimiento, UserSession evidencia ciclo de sesión y AcademicReportDraft ofrece control de versión. Los logs de worker/Nest y el filtro HTTP apoyan diagnóstico. Ninguno de estos mecanismos por sí solo reconstruye todas las mutaciones de dominio.
- La búsqueda de registros de subscribers, hooks Before/After y configuración global no mostró auditoría transversal. QueryRunner aparece en database/utils/migration-preflight.ts y database/seed-runner.ts; los escritores HTTP revisados suelen usar manager.transaction o DataSource.transaction. El resultado describe el repositorio; los triggers, operadores y privilegios efectivos de una base viva requieren validación autorizada.

## 5. Análisis transaccional

| Escenario | Contrato propuesto |
|---|---|
| Éxito | Validar y bloquear, leer proyección previa, modificar, obtener estado persistido y registrar con el mismo manager. Confirmar ambos juntos. |
| Error académico o rollback | Revertir evento y cambio. Si se requiere evidencia de rechazo, escribirla tras conocer el resultado definitivo, con código acotado y sin diff de mutación. |
| Fallo de escritura de auditoría | Propagar y revertir la mutación crítica. La prueba de Attendance combinado demuestra la política. |
| Concurrencia | Leer después de adquirir bloqueo. Para claves nuevas coordinar por entidad padre o clave lógica común, o usar SERIALIZABLE con reintento completo y unicidad. Definir orden de bloqueo. |
| Lote parcial | Cada commit contiene su detalle. El resumen se reconstruye con estados durables. Señalar explícitamente si quedaron cambios confirmados antes de un fallo. |
| Reintento | Deduplicar por operación y cambio lógico. Reconciliar por identidad durable ante respuesta perdida. Reintentar conflictos transitorios desde el inicio con límite. |
| TX anidada | Pasar manager del propietario exterior, incluso con savepoints. Los repositorios globales o conexiones nuevas no participan en esa TX. |
| Worker | Actor desde dueño persistido y ejecutor técnico. Evento dentro de TX del lote; Redis no demuestra commit. |

En GradesService.saveBulk, RETURNING aporta valores nuevos y ON CONFLICT distingue importación solo-altas de sobrescritura. Para el antes, consultar de una vez claves objetivo con un protocolo que incluyan create/update/remove y ambos importadores; proteger filas ausentes. Mantener índice único parcial y reglas de criterio individual. En Attendance mantener bloqueo de sesión en el camino completo, incluyendo edición general y borrado. En GradeScheme capturar raíz, criterios y vínculos de Course en una unidad. En roles, leer relaciones autorizantes antes y después con el mismo manager. En Reports proyectar el antes antes de mutar draft.data en memoria.

## 6. Comparación de estrategias

| Estrategia | Cobertura y atomicidad | Actor y valores | Rendimiento, compatibilidad y mantenimiento | Pruebas necesarias |
|---|---|---|---|---|
| Interceptor | HTTP, sin garantía de commit; guards pueden rechazar antes; worker queda fuera | actor HTTP, DTO/respuesta insuficientes | Bajo coste para correlación y accesos seleccionados; volumen inviable si se captura todo | orden guard/interceptor, excepciones y streaming |
| Subscriber | ORM con cobertura desigual en update/delete/upsert y SQL fuera de ORM; depende del manager activo | contexto debe propagarse, snapshots y relaciones pueden faltar | Transparencia baja en bulk y riesgo de recursión; revisar cada operación del ORM | save/update/remove, relaciones, SQL directo, QueryBuilder y rollback |
| Servicio explícito | Escritores integrados, atomicidad con manager de negocio | actor y diff de dominio | Compatible con executeReady y ejemplo combinado; mantener inventario y pruebas por entrada | cobertura, concurrencia, rollback y privacidad |
| Triggers | Escritura SQL sobre tablas instrumentadas, comparte TX | OLD/NEW, actor SQL; actor de negocio requiere contexto transaccional confiable | Coste por fila, acoplamiento al esquema y riesgo de eventos por SQL de coordinación; validar pooling Neon | permisos, migraciones, lotes, contexto y SQL directo |
| Híbrido recomendado | Servicio explícito para dominio, contexto HTTP y registro selectivo de rechazos/accesos; triggers diferidos según necesidad | proyección permitida y actor autenticado/técnico | Contexto compartido, compatibilidad con el historial combinado y costo gobernado por operación | integridad por camino, scopes, rechazos, duplicación y carga |


## 7. Modelo AuditLog propuesto

- eventId UUID, schemaVersion, occurredAt UTC timestamptz con reloj del servidor, módulo, acción y tipo/ID canónico de entidad. Resultado CONFIRMED, REJECTED, FAILED o PARTIAL según tipo de evento. La hora de inserción tiene precisión temporal y puede diferir del orden físico de commits.
- Actor tipo usuario, servicio o desconocido; ID interno, rol relevante, ejecutor técnico opcional. Contexto por IDs de facultad, carrera, curso, semestre, grupo, matrícula y sesión académica. Conservar contexto histórico al borrar o mover el registro, sin relaciones de borrado en cascada. Capturar ámbitos anterior y nuevo en traslados.
- requestId del servidor, correlationId para el flujo, operationId para bulk, origen HTTP/worker/CLI, clave idempotente y referencia opcional a evidencia de asistencia combinada. Metadatos enumerados, con límites de longitud y bytes.
- before/after JSONB versionados mediante listas permitidas por acción. Nota: score, criterio y actividad. Asistencia: método, estado y motivo codificado. Esquema: criterio, peso, estado y referencia a la materia. Roles: IDs agregados/retirados. Cuenta: estado, carrera e indicadores de campos cambiados. Borrador: versión y campos tocados. Excluir texto libre sensible por defecto.
- Alta con before nulo, borrado físico con after nulo, baja lógica con transición. Normalizar fechas, decimales y orden de relaciones. Diferenciar campo ausente, nulo y cero. Omitir no-ops. Para cambios masivos usar cabecera y detalles paginables, sin duplicar filas en JSON.
- Índice base por fecha/ID descendentes, más entidad/ID/fecha y actor/fecha si lo justifican las consultas. Evaluar scope académico/fecha y módulo/acción/fecha por selectividad. Usar columnas de alcance e índices B-tree; medir antes de GIN general, particiones o índices redundantes.
- Rol de aplicación con INSERT controlado, lector separado y roles propietarios y de retención segregados. Restringir UPDATE/DELETE a procesos autorizados. PostgreSQL no da inmutabilidad absoluta frente a administradores privilegiados. Custodia, retención, archivado y recuperación requieren política institucional, sin plazo supuesto.
- Capacidad hipotética, sin estadísticas institucionales. Sumar notas/celdas cambiadas, marcas, sesiones, matrículas, catálogo, privilegios, resúmenes bulk y accesos seleccionados; evitar doble conteo de cambios importados. A 1–2 KiB útiles por fila, 100 mil eventos/año son 0,10–0,19 GiB, 1 millón son 0,95–1,91 GiB y 10 millones son 9,54–19,07 GiB. Sumar índices, WAL, espacio muerto y backups. Multiplicar por la retención aprobada y contrastar con uso real y cargas sintéticas por estudiantes, usuarios, sesiones y tamaño de importación.

## 8. Seguridad y permisos

Nombre conceptual `audit-log.read`, siguiendo los permisos por recurso y operación del repositorio. Aplicar alcance tras el permiso y antes de los filtros solicitados. Decidir expresamente si se conserva la excepción global de SUPERADMIN. Los permisos nominales actuales de lectura de entidades no conceden acceso al historial futuro.

| Rol real | Consulta académica | Administración y filtro de actor | Exportación |
|---|---|---|---|
| ASSISTANT (auxiliar) | Matrícula auxiliar propia, vista acotada y habilitación expresa | Catálogo administrativo excluido. Actor dentro del ámbito si se aprueba | Fuera del MVP |
| DIRECTOR | Carrera verificable | Actores dentro de carrera, sin seguridad global | Permiso futuro separado |
| DEAN (decano) | Facultad verificable | Actores dentro de facultad, sin seguridad global | Permiso futuro separado |
| STUDENT | Usa sus vistas existentes de dominio | Sin acceso al historial transversal | Sin acceso |
| SUPERADMIN | Global bajo autorización institucional | Privilegios, cuentas y seguridad con habilitación definida | Permiso futuro separado y registro de exportación |
| ADMIN y TEACHER | Sin asignación inicial; revisar responsabilidad | Sin asignación inicial | Sin asignación inicial |

Career.director y Faculty.dean son referencias observadas en entities/careers/careers.entity.ts y entities/faculties/faculties.entity.ts. Validar vigencia y pertenencia antes de habilitar esos ámbitos. Aplicar autorización a listado, conteo, detalle, cursor y selector de actor. Para traslados limitar vista al lado autorizado o restringir el detalle. Rechazar consulta directa por ID sin revelar existencia. Calificaciones y seguridad administrativa pueden requerir permisos separados. C.I., R.U., IP, ubicaciones y nombres no se necesitan en la proyección inicial. Usar IDs internos con acceso controlado. Excluir identificadores de sesión de los payloads y auditar revocaciones por cuenta y alcance. Excluir contraseñas, hashes de credenciales, tokens, cookies, Authorization, secretos, cuerpos HTTP y DOCX.

| Amenaza | Mitigación |
|---|---|
| IDOR y escalación | Predicados por ámbito histórico y autoridad vigente, permisos específicos y pruebas de cruce de materia, carrera y facultad. |
| Manipulación y eliminación | Privilegios SQL separados, propietario fuera de aplicación, backups y revisión de acceso privilegiado. |
| Falsificación de actor | Actor JWT validado o dueño durable, no confiar en campos de autor del cliente ni en actor arbitrario de la cola. |
| Duplicación | Clave única por operación y paso, reintento con identidad durable y un escritor responsable por evento. |
| Inyección | Consultas parametrizadas, enums, texto escapado y saneamiento de fórmulas si se habilita exportación. |
| Saturación | Límites de intervalo, consultas, bytes, lote y concurrencia. Agregar rechazos repetitivos y medir crecimiento. |
| Exposición de PII | Proyección permitida por acción, DTO mínimo de lista, permisos de detalle y pruebas de datos sensibles. |

## 9. Operaciones masivas

BulkOperationsService.executeReady valida dueño, tipo, READY, expiración y filas. Abre SERIALIZABLE, bloquea la operación, carga filas en páginas acumuladas en memoria, llama al dominio con el mismo manager y confirma con estado COMPLETED. Grades y Attendance hacen preview bajo REPEATABLE READ y revalidan contexto al confirmar. EnrollmentImportService y CareerStudentImportService trabajan por bloques de 500. Las rutas de confirmación difieren en reconciliación, por lo que debe verificarse cada contrato antes de extender reintentos.

UserImportJobsService encola por ID de operación. UserImportWorker configura concurrencia, reintentos y recuperación de trabajos. UserImportProcessor valida y prepara fuera de la TX de escritura, revalida conflictos al persistir, confirma lotes, y reconstruye conteos de estados terminales. COMPLETED_WITH_ERRORS evidencia éxito parcial. Redis coordina trabajo y PostgreSQL conserva resultados durables.

Propuesta: registrar aceptación cuando sea relevante y cierre con conteos, correlacionar cambios individuales críticos. En executeReady, resumen y detalle dentro de la TX. En worker, evidencia por commit de lote y cierre derivado de filas durables. Capturar previos por conjuntos, insertar eventos por bloques, acotar memoria, bytes, parámetros y duración. Medir serialización, WAL, índices, respuesta perdida, reinicio y fallos definitivos con lotes ya confirmados. Mantener auditoría de cambios en el escritor real y la telemetría de preview/reintentos en contadores.

## 10. Alcance MVP

Incluir notas individuales, matriz, importación de notas y prácticas que afectan el cálculo; asistencias manuales y de autoservicio confirmadas, estados, correcciones e importaciones; ponderaciones y GradeItem; roles, permisos, cuentas, restablecimiento/revocación administrativos y altas/bajas/cambios de matrículas. Incluir resumen durable y cambios críticos en importaciones de usuarios, matrícula y carrera en la ampliación recomendada. La cobertura inicial puede salir por dominios una vez cubiertos todos sus caminos de escritura.

Diferir informes de acceso, auditoría ampliada de borradores y telemetría rutinaria de autenticación. Excluir grabación de pantalla y clics por volumen y privacidad, SIEM, detección avanzada y alertas en tiempo real por capacidad operativa, restauración automática por integridad de expedientes, auditoría forense certificada y almacenamiento externo inmutable por requisitos de custodia, y analítica compleja por alcance y esfuerzo.

## 11. Interfaz propuesta

Tabla paginada con fecha, actor, módulo, acción, entidad, contexto y resultado. Filtros por esos campos, fecha desde/hasta y entidad/ID. Detalle con diff legible, cambios de relación, altas/bajas, correlación y acceso paginado a detalles de lote. Mostrar hora local con zona y hora absoluta en detalle. Listado, filtros y detalle reciben autorización del backend. Orden estable por fecha/ID y cursor; si se habilitan órdenes alternos, solo campos escalares con sortable: true y cursor compatible.

Reutilizar `apps/materio-dashboard/src/views/admin/grade-schemes/GradeSchemesTable.tsx`, el patrón de `src/hooks/table/useDataTable.ts` y `src/api/grade-scheme.service.ts`. Nueva ruta conceptual en src/app, pantalla en src/views y contratos en src/interfaces, usando Axios existente y componentes Materio/MUI.

## 12. Impacto técnico

| Camino | Impacto y compatibilidad |
|---|---|
| Notas | Lectura/bloqueo de previos más INSERT; matriz por conjuntos. Preservar permisos AND efectivos, valores cero y respuesta de GradeMatrix. |
| Asistencia, QR y geolocalización | INSERT crítico agrega tiempo bajo bloqueo. Medir p95/p99, cierre frente a check-in y expiración; mantener estado, modo, historial y rate limiting. |
| GradeScheme/GradeItem | Revisar asociaciones, reemplazo/archivo de criterios y efecto en cálculo, evitar recálculo de expedientes en TX. |
| BulkOperations | Más WAL y duración por lote. Medir memoria y throughput, registrar modelo en DataSource API/worker y preservar idempotencia. |
| Reports | Si se incorpora borrador, escritura corta en TX. Documento y accesos son señales secundarias fuera de la TX de dominio, preservar versión y transmisión. |
| REM-3 | Mantener transporte, cookies, remember-me, refresh y revocaciones. Login y refresh rutinarios con telemetría fuera del camino crítico, revocación administrativa atómica. |
| Infraestructura | Revisar .github/workflows/ci.yml, docker-compose.yml, docker-compose.dev.yml y Dockerfiles. Compose declara PostgreSQL 18 y Redis 7.4. Confirmar pooling, versión y privilegios efectivos con Neon antes de migrar, con autorización. |

## 13. Plan AUDIT-2

1. Aprobar catálogo, alcance, retención y campos. Crear módulo, migración, escritor que exige manager y convención de actor/idempotencia.
2. Integrar Grade/Activity, GradeScheme/GradeItem y Attendance. Unificar bloqueo de escritores alternos y acordar coexistencia con evidencia combinada.
3. Integrar usuarios, privilegios, sesiones administrativas, matrículas e importaciones. Distinguir commits parciales y reconciliación.
4. Implementar consulta paginada y scope por servidor, detalle autorizado y proyecciones.
5. Implementar pantalla Materio con filtros, detalle, permiso y estados de carga.
6. Añadir pruebas de integridad antes de habilitar cada dominio. Evaluar informes y captura secundaria como entrega posterior.

## 14. Plan AUDIT-3

- PostgreSQL aislado: forzar fallo al insertar auditoría, fallo de dominio, rollback exterior y savepoints, dos altas con clave nueva, modificación cruzada con borrado, y respuesta perdida tras commit. Comprobar juntos estado y evidencia.
- Verificar concurrencia con conexiones API/worker distintas, reinicio de Redis, lote fallido y reanudación. Conciliar conteos y medir p95/p99, throughput, memoria, WAL, rendimiento de índices y planes de consulta.
- Comparar resultados académicos con ceros, notas vacías, pesos, archivado, asistencia implícita, varias sesiones por día, check-in concurrente y Reports con control de versión. Probar REM-3 y revocación con sesiones activas.
- Validar privacidad y alcance por rol, datos anteriores/nuevos en traslados, filtros y detalle por ID, bypass SUPERADMIN, privilegios SQL y datos sensibles. Probar cursor y comparación en frontend.
- Ejecutar por separado build, lint y test para `pnpm --filter aux-system-uatf-backend` y `pnpm --filter aux-system-uatf-frontend`, más build del worker y Compose aislado. Establecer explícitamente destino PostgreSQL de prueba antes de ejecutar suites.
- Preparar revisión de migración, capacidad y privilegios, respaldo/restauración y compatibilidad API/worker para una publicación futura. Despliegue sujeto a autorización posterior.

## 15. Estimación

Rangos de planificación en jornadas-persona, sujetos a política institucional, pruebas representativas y ajuste de transacciones. Se estima reutilización de dependencias actuales.

| Entrega | Archivos/módulos estimados | Jornadas |
|---|---|---|
| Núcleo y cobertura académica y de privilegios inicial | 20–35 archivos, 6–9 módulos y pruebas, complejidad alta en concurrencia | 12–20 |
| Alcance recomendado con importaciones, matrículas y UI | 35–60 archivos totales, 10–15 módulos/componentes | 22–38 acumuladas |
| AUDIT-3 | Entorno aislado, suites y revisión de infraestructura | 5–10 adicionales |

El coste depende de roles y ámbitos verificables, volumen, compatibilidad con historial combinado y disponibilidad de entorno PostgreSQL/Redis. Postergables exportación, accesos a informes, telemetría ampliada, particionado y triggers.

## 16. Riesgos y decisiones pendientes

1. Aprobar visibilidad por rol y ámbito, fuente fiable para DIRECTOR/DEAN, acceso a historia después de un traslado y excepción SUPERADMIN.
2. Acordar retención, responsable de purga/restore, auditoría de acceso privilegiado, granularidad de datos académicos y tratamiento de IP.
3. Decidir referencia o almacenamiento común para evidencia combinada, y semántica de publicación/descarga de informes.
4. Medir límites de latencia y carga, seleccionar bloqueo para claves de nota nuevas, límites de reintentos y contratos de respuesta perdida.
5. Confirmar escritores fuera del repositorio, versión/privilegios Neon y política de despliegue. Definir si hay historia desde activación o una reconstrucción acotada con procedencia.
6. Acordar códigos de rechazo que conservan valor de auditoría y su política de volumen. Distinguir fallos sin commit de fallos parciales.

## 17. Veredicto

**Viable para AUDIT-2 por dominios.** Cada integración crítica debe producir una sola evidencia del cambio real y conservar atomicidad en todos sus escritores. El modo combinado de Attendance aporta el precedente, mientras notas masivas, ponderaciones y worker requieren especial validación de concurrencia.

Verificación de AUDIT-1: Git, instrucciones, revisión estática de rutas, configuración, persistencia, pruebas, migraciones y patrones de UI. La regla /docs de .gitignore deja este archivo fuera del estado Git ordinario. La verificación dinámica se reserva para AUDIT-3. No se ejecutaron suites, builds, migraciones, seed, servicios ni despliegues.
