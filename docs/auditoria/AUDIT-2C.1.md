# AUDIT-2C.1 — Auditoría transaccional administrativa

## 1. Resumen ejecutivo

Las operaciones individuales de usuarios, roles, permisos, revocaciones, recuperación administrativa y matrículas registran evidencia con el manager que confirma el cambio. El historial distingue el administrador, el objetivo y el titular que consuma una recuperación.

## 2. Estado inicial

Rama dev en 5bf8eaa. El índice estaba limpio y el árbol incluía las fases anteriores sin confirmar, sus informes y cambios locales a .gitignore. Se revisaron AGENTS.md, AUDIT-1, AUDIT-2A y AUDIT-2B.1 a AUDIT-2B.4. La configuración local existente deja visible docs.

## 3. Inventario de escritores

Rutas bajo /api. Los controladores entregan CurrentUser y conservan sus decoradores y validaciones existentes.

| Ruta | Controlador y escritor | Permiso o alcance | Escritura, transacción y punto de evidencia |
| --- | --- | --- | --- |
| POST /users | UsersController → UsersService.create | user.create | Alta y relación user_role; manager de usuarios. |
| PATCH /users/:idUser | UsersController → UsersService.update | user.update | Perfil administrativo y, si cambia la contraseña, revocación; raíz User bloqueada. |
| DELETE /users/:idUser; PATCH /users/reactivate/:idUser | UsersController → UsersService.delete/reactivate | user.delete / user.reactivate | Estado de User y revocación en baja; manager de usuarios. |
| PATCH /users/assign-roles/:idUser | UsersController → UsersService.assignRoles | user.assign-roles | Agrega roles y usa el bloqueo de la cuenta en la transacción. |
| POST /roles; PUT o DELETE /roles/:idRole; PATCH /roles/reactivate/:idRole | RolesController → RolesService.create/update/delete/reactivate | role.create/update/delete/reactivate | Catálogo, relación role_permission y revocaciones causadas por edición o baja. |
| PATCH /roles/assign-permissions/:idRole | RolesController → RolesService.assignPermissions | role.assign-permissions | Agrega permisos bajo bloqueo de Role. |
| POST /permissions; PATCH o DELETE /permissions/:idPermission; PATCH /permissions/reactivate/:idPermission | PermissionsController → PermissionsService.create/update/delete/reactivate | permission.create/update/delete/reactivate | Catálogo y revocaciones causadas por edición o baja. |
| PATCH /sessions/revoke/:idSession; PATCH /sessions/revoke-all | SessionsController → SessionsService.revokeSessionById/revokeAllSessions | sessions.revoke-one / sessions.revoke-all | Revoca una sesión o las sesiones de la propia cuenta según el contrato vigente. |
| POST /users/:idUser/password-reset | UserPasswordRecoveryController → PasswordRecoveryService.requestByAdministrator | user.reset-password y verificación actual de SUPERADMIN y objetivo | Reserva y evidencia juntas. Comunicación externa posterior. |
| Consumo por el titular | PasswordRecoveryService.reset | Prueba de recuperación existente | Contraseña, revocaciones y consumo comparten manager. El evento se limita a reservas administrativas correlacionadas. |
| POST /enrollments; PATCH o DELETE /enrollments/:idEnrollment; PATCH /enrollments/reactivate/:idEnrollment | EnrollmentsController → EnrollmentsService.create/update/delete/reactivate | enrollment.create/update/delete/reactivate | Escritura individual con contexto histórico. Se preservan restricciones sobre historial relacionado. |
| Importaciones, workers, seeders, autoservicio y SQL externo | Escritores especializados | Según flujo | Fuera de esta fase. Revocaciones causadas por el cambio administrativo se contabilizan junto al evento causal. |

## 4. Arquitectura

Los módulos afectados importan AuditModule. administrative-audit.ts adapta datos permitidos al AuditService. Los servicios de dominio conservan la propiedad de su transacción y los guards vigentes continúan autorizando las rutas.

## 5. Usuarios

USER CREATE incluye estado y roles iniciales. UserCreateDto carece de asignación de carrera. Los cambios de datos personales o contraseña se representan por indicadores booleanos. En baja o actualización de contraseña se contabilizan sesiones revocadas dentro de la transacción.

## 6. Roles

ROLE registra alta, edición y cambios de estado. La edición sustituye el conjunto de permisos y permite registrar ambos estados con los IDs agregados y retirados. La baja sigue siendo lógica.

## 7. Permisos

PERMISSION registra nombre funcional y estado. La entidad usa un único campo name como identificador funcional. Las descripciones se representan por un indicador de cambio. El cambio causal explica la revocación sin multiplicar eventos por usuario afectado.

## 8. Asignación de roles

USER_ROLE compara conjuntos de IDs y guarda agregados y retirados. La API dedicada agrega roles. Conserva el rechazo de un rol ya asignado y la política existente de sesiones.

## 9. Asignación de permisos

ROLE_PERMISSION registra la incorporación desde la ruta dedicada. Cuando el reemplazo tiene lugar mediante PUT de Role, ROLE guarda la proyección completa y su diferencia.

## 10. Sesiones administrativas

USER_SESSION registra la cuenta objetivo y conteos efectivos, con alcance individual o colectivo. No se almacena el ID de sesión ni el material de autenticación. Las revocaciones causadas por cambios de privilegio se resumen en el evento causal. Si la configuración se mantiene pero se revocan sesiones, un único evento de revocación conserva el alcance de rol o permiso.

## 11. Restablecimiento administrativo

PASSWORD_RECOVERY CREATE representa la reserva autorizada y no el envío ni la entrega del correo. UPDATE representa el consumo realizado por el titular. La migración TrackAdministrativeRecoveryCorrelation añade una columna UUID nullable en password_recovery_requests. Su valor es independiente del identificador privado utilizado en el proceso. Los dos hechos comparten correlación y conservan actores distintos.

## 12. Matrículas

ENROLLMENT conserva IDs internos de usuario, curso, semestre y matrícula, grupo del curso, rol académico y estado. El grupo se deriva de la materia. La proyección previa conserva el contexto anterior incluso al cambiar de materia.

## 13. Actor y contexto

El actor de las rutas administrativas proviene del JWT validado por los guards existentes. En recuperación consumada la prueba vigente identifica al titular. En matrícula antes y después se proyecta el contexto al momento del cambio.

## 14. Proyecciones

Se validan los campos de cada entidad en audit-event.ts. Los datos administrativos de catálogo se acotan a 512 caracteres y el indicador de cambio reconoce diferencias más allá del texto acotado. Los conjuntos de IDs se ordenan y deduplican. Los límites existentes de auditoría también se aplican a este dominio.

## 15. Atomicidad

La evidencia utiliza el manager del cambio académico o administrativo. Un fallo de escritura revierte catálogo, relaciones, revocaciones y cambios de estado correspondientes. Los correos salen después de reservar y confirmar en PostgreSQL.

## 16. Concurrencia

Usuarios y roles serializan asignaciones con el bloqueo de sus respectivas filas raíz. Los permisos, las matrículas y la revocación individual se bloquean antes de capturar el estado mutable. La revocación colectiva actualiza filas activas en una sola sentencia y PostgreSQL informa el conteo efectivo. La recuperación conserva su orden previo de bloqueo de cuentas, por ID ascendente.

## 17. Idempotencia

La unicidad central se usa para cada evidencia. Las solicitudes independientes mantienen correlaciones distintas. Las comparaciones y las condiciones de revocación o consumo evitan eventos adicionales ante repeticiones equivalentes.

## 18. Privacidad

La tabla central no recibe identificadores privados de recuperación, correo, contraseñas, hashes, cookies, tokens, cuerpos HTTP ni identificadores personales. La recuperación distingue reserva, consumo y rechazo de la API. El rechazo carece de evento confirmado.

## 19. Pruebas unitarias

Se conservan los fixtures de dominio y los contratos de sesión. Los fixtures que construyen los servicios con Nest incorporan el proveedor AuditService.

## 20. Pruebas PostgreSQL

La integración administrativa usa una base desechable en 127.0.0.1 y comprueba el destino. Cubre asignación concurrente de roles y permisos, privacidad de User, rollback de una sustitución de permisos, revocación individual concurrente, traslado de matrícula y rollback de desactivación, revocación y baja de matrícula. Incluye bajas lógicas, reactivaciones y operaciones equivalentes.

## 21. Pruebas HTTP

La integración de recuperación existente usa autenticación y permisos reales, prueba rechazos y verifica que reserva y consumo identifican actores distintos mediante la misma correlación.

## 22. Regresión

La primera corrida focalizada incluyó calificaciones individuales y matriz, ponderaciones, importación de asistencia, Reports y BulkOperations. Aprobó 231 pruebas y omitió nueve. Cuatro pruebas de REM-3 fallaron en el fixture de revocación simulado. Se corrigió el doble para reflejar la transacción y la actualización colectiva. La corrida completa en serie con PostgreSQL desechable cerró con 130 suites aprobadas, seis omitidas, 1458 pruebas aprobadas, 49 omitidas y cero fallas. Las suites PostgreSQL usan directorios y puertos efímeros independientes. La corrida en serie evitó el arranque concurrente de clústeres y no reprodujo las incidencias de Windows reportadas en AUDIT-2B.4. TypeScript, ESLint, Prettier, ambos builds y git diff --check pasaron.

## 23. Rendimiento

Se mide un recorrido sintético de alta, asignaciones y actualizaciones de cuenta. El recorrido de alta, asignaciones simultáneas y actualizaciones de cuenta tomó 240 ms en la corrida final. No se mide el costo marginal de AuditService ni se extrapola al servicio remoto.

## 24. Limitaciones

El correo solo puede verificarse mediante su flujo de entrega externo. Las reservas anteriores a la migración carecen de correlación administrativa. Los clientes HTTP actuales no proporcionan una clave durable para deduplicar solicitudes distintas. El bloqueo de filas raíz cubre los escritores instrumentados. Las importaciones y escrituras directas deben coordinarse en su fase. Las revocaciones colectivas con poblaciones parcialmente solapadas dependen del bloqueo de filas de PostgreSQL. No se verificaron todos los cruces entre catálogos, sesiones y escritores externos.

## 25. Riesgos para AUDIT-2C.2

Conservar identidad durable de los trabajos, acordar el orden de bloqueos con los escritores individuales y evitar duplicar eventos por un mismo cambio. AUDIT-2D debe considerar el contexto anterior y posterior de matrículas trasladadas al autorizar la consulta histórica.

## 26. Veredicto

**IMPLEMENTADO Y VERIFICADO.** Las pruebas habilitadas comprobaron atomicidad, concurrencia, privacidad y regresiones. Se aplicó la migración de correlación solo en entornos desechables, sin acciones en NeonDB, despliegues, commits ni pushes.
