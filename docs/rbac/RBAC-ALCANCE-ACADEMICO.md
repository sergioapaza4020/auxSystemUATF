# RBAC y alcance académico

Rama dev. Corte de revisión del 7 de diciembre de 2026.

## Hallazgos y cambios

- Docente, director y decano partían con listas vacías. El nuevo permiso habilita consultas con filtros en PostgreSQL. Las relaciones consideradas son UserCourse, la matrícula docente por semestre, Career.director y Faculty.dean. Los listados y las lecturas por ID usan los mismos criterios y las consultas paginadas cuentan registros autorizados.
- User.careers identifica afiliación académica. La carrera administrativa tiene una columna independiente y nullable, users.admin_career_id. SUPERADMIN asigna la carrera a través de PUT /api/academic-scope/administrators/:idUser/career/:idCareer. El cambio se registra en auditoría y las escrituras administrativas comprueban la asignación vigente.
- Una materia compartida puede consultarse con una carrera autorizada. Los registros de estudiantes, auxiliares y borradores se filtran por la pertenencia de la persona a una carrera autorizada para los perfiles institucionales. Las personas sin carrera declarada quedan fuera de esas consultas. El docente con asignación por UserCourse tiene alcance sobre el paralelo asignado. Si la asignación existe como matrícula docente, los registros se limitan al semestre correspondiente.
- ADMIN puede crear materias vinculadas a su carrera y editar materias exclusivas de ella. Las mutaciones de matrículas verifican a la persona y la materia, tanto para el origen como para el destino cuando cambia la asignación. Las matrículas de director o decano quedan fuera de este permiso. ADMIN puede actualizar datos académicos de usuarios no privilegiados de su carrera y revocar una sesión individual de esos usuarios.
- Una autorización de otra función personal se conserva en ámbitos del alumno o auxiliar. Para los roles institucionales se filtran los permisos antiguos de operación global. SUPERADMIN conserva su bypass y las rutas personales conservan sus validaciones existentes.
- La consulta académica del menú usa las rutas limitadas. Las calificaciones se muestran tal como están registradas. Los informes se exponen como un índice de borradores, con fecha y versión.

## Archivos principales

- Alcance y guardia en `apps/backend-nest/src/common/utils/academic-role-scope.ts`, `career-administration-scope.ts` y `core/guards/permissions/permissions.guard.ts`.
- Consultas institucionales en `apps/backend-nest/src/controllers/academic-scope` y `apps/backend-nest/src/services/academic-scope`. Los controllers y servicios de actividades, cursos, matrículas, usuarios y sesiones aplican sus verificaciones de recurso.
- Asignación explícita en las entidades `User` y `Career`. Migración `1796688000000-AcademicRoleScope.ts`. Catálogos, seeder y comando en `apps/backend-nest/src/database`.
- Pantalla `/dashboard/academic-scope`, API Axios correspondiente y navegación vertical de Materio.

## Aplicación sobre una base existente

1. Aplicar AcademicRoleScope1796688000000 con el procedimiento habitual de migraciones en una ventana revisada. La migración solo agrega una columna y su clave foránea. Las cuentas ADMIN quedan sin carrera hasta que exista una asignación explícita.
2. Ejecutar pnpm --filter aux-system-uatf-backend seed:academic-roles con la base de destino verificada. La operación actualiza los cuatro roles institucionales dentro de una transacción y retira únicamente los permisos ADMIN administrados históricamente que ahora tienen otra política. Conserva los permisos personalizados en la base y evita ejecutar el seed académico general.
3. Registrar cada carrera administrativa desde una sesión SUPERADMIN. Verificar la relación institucional de docentes, directores y decanos. Las personas afectadas deben renovar su sesión para recibir los permisos nuevos en JWT. Si se requiere aplicación inmediata, cerrar sus sesiones con el procedimiento administrativo existente.

## Límites de la entrega

- Quedan pendientes el alta y la búsqueda administrativa de usuarios, la gestión masiva de sesiones e importaciones por carrera y la configuración institucional específica. Las pantallas de gestión de matrículas, cuentas y sesiones de carrera quedan pendientes. Las operaciones globales de dichos módulos se cierran para estos roles, incluso con permisos previos.
- El índice de informes respeta el ámbito. Quedan pendientes la lectura del contenido y las descargas DOCX/ZIP institucionales. Las rutas de generación del auxiliar conservan sus reglas propias.
- Los permisos personalizados siguen existiendo en el catálogo. El guard restringe la combinación con roles institucionales a operaciones con controles de ámbito identificados.

## Verificación

- La regresión estándar de NestJS dio 1.026 pruebas aprobadas. Se ejecutó antes de añadir las últimas pruebas específicas del guard y del controller HTTP.
- Las cinco suites focalizadas de backend pasaron 43 pruebas en la ejecución con PostgreSQL desechable. Incluyeron la auditoría de migraciones, la consulta de un paralelo propio y ajeno, los límites de facultad y carrera, y los permisos antiguos o asignados a un rol incompatible. Una prueba HTTP posterior verificó 200 en la materia propia, 404 en lecturas ajenas y 403 en escritura del docente.
- En Materio pasaron 1.148 pruebas. Quedaron dos fallos en AccountSettings.test.tsx relacionados con cambios locales previos de presentación del perfil. La suite del menú institucional pasó. Compilaron ambas aplicaciones y se comprobó TypeScript.
- La migración y las escrituras de integración solo se ejecutaron en PostgreSQL desechable. No se ejecutó la sincronización contra una base institucional, ni se desplegó el cambio.

## Matriz de rutas

Cada fila indica la ruta, la condición RBAC, los roles sembrados (S = SUPERADMIN), y la regla aplicable. Para perfiles institucionales el permiso de JWT se evalúa junto con la política de ámbito.

| Método y ruta | Permiso | Roles sembrados | Alcance, validación y cambio |
| --- | --- | --- | --- |
| GET /api | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/academic-scope/courses | academic-scope.read | S, ADMIN, TEACHER, DIRECTOR, DEAN | Consulta filtrada en base de datos. |
| GET /api/academic-scope/courses/:idCourse | academic-scope.read | S, ADMIN, TEACHER, DIRECTOR, DEAN | Consulta filtrada en base de datos. |
| GET /api/academic-scope/courses/:idCourse/:records | academic-scope.read | S, ADMIN, TEACHER, DIRECTOR, DEAN | Consulta filtrada en base de datos. |
| GET /api/academic-scope/careers | academic-scope.read | S, ADMIN, TEACHER, DIRECTOR, DEAN | Consulta filtrada en base de datos. |
| POST /api/academic-scope/courses | academic-scope.manage-course | S, ADMIN | ADMIN asignado. Alta asociada a su carrera y edición exclusiva. |
| PATCH /api/academic-scope/courses/:idCourse | academic-scope.manage-course | S, ADMIN | ADMIN asignado. Alta asociada a su carrera y edición exclusiva. |
| PUT /api/academic-scope/administrators/:idUser/career/:idCareer | academic-scope.assign-admin | S | Asignación explícita, solo SUPERADMIN y con auditoría. |
| GET /api/activities | activity.get-all | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/activities/course/:idCourse | activity.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/activities/grade-scheme-detail/:idGradeSchemeDetail | activity.get-by-grade-scheme-detail | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PUT /api/activities/:idActivity | activity.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| DELETE /api/activities/:idActivity | activity.delete | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/activities/reactivate/:idActivity | activity.reactivate | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/import/:enrollmentId/template | attendance.save | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/import/:enrollmentId/preview | attendance.save | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/import/:enrollmentId/:operationId/confirm | attendance.save | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession/combined-challenge | attendance.qr.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession/combined-check-in | attendance.qr.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/sessions/:idSession/audit | attendance.session.get-one | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/sessions/:idSession/qr | attendance.qr.get | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/qr | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession/qr-check-in | attendance.qr.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession/qr-context | attendance.qr.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/sessions/:idSession/qr-own-mark | attendance.qr.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession/check-in | attendance.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/student/my/:idEnrollment/sessions | attendance.check-in | S, STUDENT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions | attendance.session.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/sessions/enrollment/:idEnrollment | attendance.session.get-by-enrollment | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/sessions/:idSession | attendance.session.get-one | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/geolocation | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/activate | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/open-now | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/close | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/cancel | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/attendances/sessions/:idSession | attendance.save | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/student/:idEnrollment | attendance.student.get | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/attendances/student/my/:idEnrollment | enrollment.get-my-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession/topic | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/attendances/sessions/:idSession | attendance.session.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| DELETE /api/attendances/sessions/:idSession | attendance.session.delete | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| DELETE /api/attendances/sessions/:idSession/students/:idEnrollment | attendance.delete | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/audit-logs | audit-log.read | S | Consola global de auditoría con comprobación de SUPERADMIN. |
| GET /api/audit-logs/options | audit-log.read | S | Consola global de auditoría con comprobación de SUPERADMIN. |
| GET /api/audit-logs/:eventId/context | audit-log.read | S | Consola global de auditoría con comprobación de SUPERADMIN. |
| GET /api/audit-logs/:eventId | audit-log.read | S | Consola global de auditoría con comprobación de SUPERADMIN. |
| POST /api/auth/session/login | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/session/refresh | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/session/logout | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/check-registration | — | Público | Ruta pública declarada con sus controles propios. |
| POST /api/auth/login | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/auth/me | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| PATCH /api/auth/me | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| PATCH /api/auth/me/password | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/refresh-access-token | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/password-recovery/request | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/password-recovery/verify | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/auth/password-recovery/reset | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/careers/:careerId/students/import/template | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/careers/:careerId/students/import/preview | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/careers/:careerId/students/import/preview/:operationId | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/careers/:careerId/students/import/:operationId/status | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/careers/:careerId/students/import | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/careers | career.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/careers | career.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/careers/name/:name | career.get-one-by-name | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/careers/id/:idCareer | career.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/careers/:idCareer | career.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/careers/reactivate/:idCareer | career.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/careers/:idCareer | career.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/courses | course.get-all | S, ADMIN, STUDENT, ASSISTANT | Consulta institucional filtrada. Se preserva el catálogo existente de los demás perfiles. |
| POST /api/courses | course.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/courses/name/:name | course.get-one-by-name | S, ADMIN | Consulta institucional filtrada. Se preserva el catálogo existente de los demás perfiles. |
| GET /api/courses/id/:idCourse | course.get-one-by-id | S, ADMIN | Consulta institucional filtrada. Se preserva el catálogo existente de los demás perfiles. |
| DELETE /api/courses/:idCourse | course.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/courses/reactivate/:idCourse | course.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/courses/:idCourse | course.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/enrollments/import/template | enrollment.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/enrollments/import/preview | enrollment.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/enrollments/import/preview/:operationId | enrollment.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/enrollments/import/:operationId/status | enrollment.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/enrollments/import | enrollment.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/enrollments | enrollment.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/enrollments | enrollment.create o academic-scope.manage-enrollment | S, ADMIN | ADMIN asignado, afiliación de la persona y materia de su carrera. Los destinos de cambio se comprueban. |
| GET /api/enrollments/my-enrollments | enrollment.get-my-enrollments | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/my-enrollments/:idEnrollment | enrollment.get-my-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/managed/:idEnrollment | enrollment.get-managed-enrollment | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/:idEnrollment/students | enrollment.get-students-by-enrollment | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/:idEnrollment/students/:studentEnrollmentId/grade-summary | grade.get-by-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/:idEnrollment/student-grade-summary | grade.get-by-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/enrollments/id/:idEnrollment | enrollment.get-one-by-id | S, ASSISTANT | Se exige titularidad al auxiliar. El administrador consulta por la ruta nueva. |
| PATCH /api/enrollments/:idEnrollment | enrollment.update o academic-scope.manage-enrollment | S, ADMIN | ADMIN asignado, afiliación de la persona y materia de su carrera. Los destinos de cambio se comprueban. |
| DELETE /api/enrollments/:idEnrollment | enrollment.delete o academic-scope.manage-enrollment | S, ADMIN | ADMIN asignado, afiliación de la persona y materia de su carrera. Los destinos de cambio se comprueban. |
| PATCH /api/enrollments/reactivate/:idEnrollment | enrollment.reactivate o academic-scope.manage-enrollment | S, ADMIN | ADMIN asignado, afiliación de la persona y materia de su carrera. Los destinos de cambio se comprueban. |
| GET /api/faculties | faculty.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/faculties | faculty.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/faculties/name/:name | faculty.get-one-by-name | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/faculties/id/:idFaculty | faculty.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PUT /api/faculties/update/:idFaculty | faculty.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/faculties/:idFaculty | faculty.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/faculties/reactivate/:idFaculty | faculty.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grade-items | grade-item.get-all | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/grade-items | grade-item.create | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grade-items/name/:name | grade-item.get-one-by-name | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grade-items/id/:idGradeSchemeItem | grade-item.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/grade-items/:idGradeSchemeItem | grade-item.delete | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/grade-items/reactivate/:idGradeSchemeItem | grade-item.reactivate | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/grade-items/:idGradeItem | grade-item.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/assistant-grade-schemes/course/:idCourse/types | assistant-grade-scheme.get-one | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/assistant-grade-schemes/course/:idCourse/types | assistant-grade-scheme.create o assistant-grade-scheme.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/assistant-grade-schemes/course/:idCourse | assistant-grade-scheme.get-one | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/assistant-grade-schemes/course/:idCourse | assistant-grade-scheme.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PUT /api/assistant-grade-schemes/:idAssistantGradeScheme | assistant-grade-scheme.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| DELETE /api/assistant-grade-schemes/:idAssistantGradeScheme | assistant-grade-scheme.delete | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/assistant-grade-schemes/reactivate/:idAssistantGradeScheme | assistant-grade-scheme.reactivate | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/grade-schemes | grade-scheme.get-all | S, STUDENT, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/grade-schemes | grade-scheme.create | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/grade-schemes/course/:idCourse | grade-scheme.create | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grade-schemes/name/:name | grade-scheme.get-one-by-name | S, STUDENT, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grade-schemes/id/:idGradeScheme | grade-scheme.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PUT /api/grade-schemes/update/:idGradeScheme | grade-scheme.update | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/grade-schemes/:idGradeScheme | grade-scheme.delete | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/grade-schemes/reactivate/:idGradeScheme | grade-scheme.reactivate | S, ASSISTANT | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/grades/import/:enrollmentId/template | grade.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/grades/import/:enrollmentId/preview | grade.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/grades/import/:enrollmentId/:operationId/confirm | grade.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/grades/matrix/:idEnrollment | grade.get-by-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/grades/bulk/:idEnrollment | grade.create o grade.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| POST /api/grades | grade.create | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/grades/enrollment/:idEnrollment | grade.get-by-enrollment | S, STUDENT, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/grades/:idGrade | grade.get-one | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| PATCH /api/grades/:idGrade | grade.update | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| DELETE /api/grades/:idGrade | grade.remove | S, ASSISTANT | Permiso identificado para operación personal o de auxiliar. El servicio comprueba su contexto. |
| GET /api/permissions | permission.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/permissions | permission.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/permissions/name/:name | permission.get-one-by-name | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/permissions/id/:idPermission | permission.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/permissions/:idPermission | permission.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/permissions/reactivate/:idPermission | permission.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/permissions/:idPermission | permission.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/reports/contexts/:idEnrollment/documents/all | enrollment.get-students-by-enrollment | S, ASSISTANT | Contexto de matrícula de auxiliar, con las validaciones de informes existentes. |
| GET /api/reports/contexts/:idEnrollment/documents/:document | enrollment.get-students-by-enrollment | S, ASSISTANT | Contexto de matrícula de auxiliar, con las validaciones de informes existentes. |
| GET /api/reports/contexts | enrollment.get-students-by-enrollment | S, ASSISTANT | Contexto de matrícula de auxiliar, con las validaciones de informes existentes. |
| GET /api/reports/contexts/:idEnrollment | enrollment.get-students-by-enrollment | S, ASSISTANT | Contexto de matrícula de auxiliar, con las validaciones de informes existentes. |
| PATCH /api/reports/contexts/:idEnrollment/draft | enrollment.get-students-by-enrollment | S, ASSISTANT | Contexto de matrícula de auxiliar, con las validaciones de informes existentes. |
| GET /api/roles | role.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/roles | role.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/roles/name/:name | role.get-one-by-name | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/roles/id/:idRole | role.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/roles/assign-permissions/:idRole | role.assign-permissions | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PUT /api/roles/:idRole | role.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/roles/:idRole | role.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/roles/reactivate/:idRole | role.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/semesters | semester.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/semesters | semester.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/semesters/current | semester.get-current-semester | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/semesters/id/:idSemester | semester.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/semesters/:idSemester | semester.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/semesters/reactivate/:idSemester | semester.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/semesters/:idSemester | semester.update | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/sessions/me | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| PATCH /api/sessions/me/others | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| PATCH /api/sessions/me/others/:idSession | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/sessions | sessions.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/sessions/logout | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| PATCH /api/sessions/revoke/:idSession | sessions.revoke-one o academic-scope.revoke-session | S, ADMIN | ADMIN asignado. El usuario objetivo pertenece a su carrera y tiene solo roles académicos ordinarios. |
| PATCH /api/sessions/revoke-all | sessions.revoke-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/me/email-change | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/users/me/email-change | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/users/email-change/confirm | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/users/me/avatar | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| GET /api/users/id/:idUser/avatar | user.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PUT /api/users/me/avatar | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| DELETE /api/users/me/avatar | — | Sesión válida | Autenticación o titularidad en el flujo existente. |
| POST /api/users/:idUser/password-reset | user.reset-password | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/users/import/:operationId/confirm | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/import/:operationId/status | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users | user.get-all | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/users/import/preview | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/import/preview/:operationId | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/users/import | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/import/template | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| POST /api/users | user.create | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/email/:email | user.get-one-by-email | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/username/:username | user.get-one-by-username | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| GET /api/users/id/:idUser | user.get-one-by-id | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/users/assign-roles/:idUser | user.assign-roles | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| DELETE /api/users/:idUser | user.delete | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/users/reactivate/:idUser | user.reactivate | S | Catálogo u operación global. Los roles institucionales quedan bloqueados. |
| PATCH /api/users/:idUser | user.update o academic-scope.manage-member | S, ADMIN | ADMIN asignado. El usuario objetivo pertenece a su carrera y tiene solo roles académicos ordinarios. |

Rutas inventariadas: 190.
Permisos declarados ausentes del catálogo: ninguno.
