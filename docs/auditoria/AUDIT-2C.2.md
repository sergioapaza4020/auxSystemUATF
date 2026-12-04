# AUDIT-2C.2 — Importaciones administrativas y workers

## 1. Resumen ejecutivo

Las altas de usuarios y matrículas, las asignaciones iniciales de carrera y los resultados durables de importación comparten transacción con AuditService. El registro de altas incluye los roles iniciales. El worker distingue titular humano y ejecutor técnico.

## 2. Estado inicial

Rama dev, base 5bf8eaa e índice limpio. El árbol contenía las fases anteriores y cambios locales de documentación y .gitignore. Se revisaron AGENTS.md y los informes de AUDIT-1 a AUDIT-2C.1. La configuración local permite que Git vea docs.

## 3. Inventario de escritores

Rutas bajo /api.

| Flujo | Vista previa y confirmación | Escritor efectivo | Autorización y transacción |
| --- | --- | --- | --- |
| Usuarios | POST /users/import/preview y POST /users/import/:operationId/confirm | UserImportJobsService encola, UserImportProcessor escribe | user.create y titular durable. READ COMMITTED por lote, con bloqueo BulkOperation y filas pendientes. |
| Matrículas | POST /enrollments/import/preview y POST /enrollments/import | EnrollmentImportService dentro de BulkOperationsService.executeReady | enrollment.create, titular y ámbito académico. SERIALIZABLE, un commit por operación. |
| Estudiantes a carreras | POST /careers/:careerId/students/import/preview y POST /careers/:careerId/students/import | CareerStudentImportService dentro de BulkOperationsService.executeReady | career.update, titular y carrera coincidente. SERIALIZABLE, un commit por operación. |
| Mantenimiento de autorizaciones Attendance | AttendanceAuthorizationMaintenance | Servicio técnico | Limpia autorizaciones vencidas. No escribe cambios administrativos ni marcas. |

## 4. Arquitectura

ImportAudit adapta las proyecciones a AuditService.recordMany. La API y WorkerModule comparten AuditModule. Un callback opcional de executeReady registra el resumen de importadores administrativos síncronos después de persistir el estado terminal y antes del commit. Los consumidores académicos no solicitan ese callback.

## 5. Usuarios

UserImportProcessor utiliza solo usuarios devueltos por INSERT RETURNING, después del vínculo con Role. Los conflictos de unicidad conservan sus resultados de fila y no producen altas ficticias.

## 6. Matrículas

EnrollmentImportService registra las cuentas nuevas con su rol inicial y cada matrícula insertada con su ID generado, usuario, materia, grupo, semestre y rol. Las cuentas reutilizadas no vuelven a generar un alta. Las matrículas omitidas no generan eventos.

## 7. Estudiantes a carreras

El importador vigente solo permite asignar usuarios sin carrera. El UPDATE condicional hace de esa ausencia un requisito del cambio confirmado. La evidencia conserva null como origen y el ID destino como estado nuevo. Las asignaciones previas, incluida la misma carrera, siguen la validación existente.

## 8. BullMQ

Se conserva la configuración de colas y el ejecutor existente. El payload suministra OperationId. Los conteos y estados terminales proceden de PostgreSQL. Redis coordina la entrega y los reintentos del trabajo.

## 9. Actor y ejecutor

Los flujos HTTP usan el usuario autenticado cuya propiedad verifica executeReady. El procesador carga createdBy desde BulkOperation y verifica de nuevo propietario y tipo bajo bloqueo antes de aplicar un lote o finalizar la operación. El actor de la transición FAILED también se resuelve desde PostgreSQL. El ejecutor técnico es USER_IMPORT_WORKER.

## 10. OperationId y correlación

Los eventos comparten OperationId y correlación. Cada registro incluye el tipo de importación. El worker registra la primera fila del lote como identificador contextual de esa confirmación.

## 11. Auditoría por lote

El worker usa lotes configurables entre 1 y 1000, con 250 por defecto. Cada lote confirmado tiene un resumen con el delta de conteos reconstruidos desde filas terminales. Los dos importadores síncronos procesan escrituras organizadas en bloques de 500 dentro de la misma transacción.

## 12. Resultados parciales

Las filas rechazadas conservan su estado durable. Los resúmenes distinguen BATCH_COMMITTED, COMPLETED, COMPLETED_WITH_ERRORS y FAILED. Los conteos de un FAILED permiten distinguir las filas procesadas, fallidas y pendientes sin cambiar retroactivamente lotes confirmados. La evidencia de FAILED acredita la transición durable de estado.

## 13. Idempotencia

Las claves centrales derivan de OperationId, tipo, acción y entidad. Los resúmenes del worker distinguen lote y finalización. La unicidad y la comparación de contenidos las controla AuditService.

## 14. Reintentos

Los trabajos duplicados vuelven a consultar filas pendientes bajo el bloqueo de BulkOperation. Los estados terminales impiden reaplicar mutaciones. Matrículas conserva su respuesta durable. Carreras conserva el conflicto al repetir la confirmación de una operación completada.

## 15. Concurrencia

El worker protege la cabecera, el rol activo y las filas pendientes. Las restricciones únicas coordinan altas contra escritores individuales. Los importadores síncronos mantienen SERIALIZABLE y los conflictos existentes. Carrera exige careers IS NULL bajo el bloqueo de escritura de PostgreSQL. El previo de carrera es el estado certificado por ese predicado.

## 16. Atomicidad

Se reutiliza el EntityManager de cada lote o importación. Si falla un alta, su relación o su auditoría, el commit afectado revierte. En el worker, los commits de lotes anteriores conservan usuarios, relaciones, estados y auditoría.

## 17. Proyecciones permitidas

USER conserva estado y roles iniciales o carrera anterior y posterior. ENROLLMENT conserva IDs internos y contexto académico. BULK_IMPORT conserva estado y conteos.

## 18. Seguridad

La evidencia excluye contraseñas, hashes, correo, C.I., R.U., archivos, filas originales y texto de errores. El worker conserva la sanitización existente de excepciones que se envían a Redis.

## 19. Rendimiento

Las auditorías se insertan por bloques. La corrida completa midió 584 ms para el recorrido sintético de dos filas, fallo del segundo lote y reintento. El tiempo no representa latencia de producción ni costo marginal de la auditoría. No se midieron bloques de 50 o 500 usuarios.

## 20. Pruebas unitarias

Los fixtures de los tres escritores verifican las reglas originales y permiten aislar la auditoría del almacén simulado. El fixture del módulo worker registra el repositorio exigido por AuditModule.

## 21. PostgreSQL

La integración comprueba destino local y desechable. Ejercita rollback de matrícula, carrera y segundo lote de usuarios, confirmación durable, actor, privacidad y reintento concurrente del procesador.

## 22. HTTP

La integración ejecuta los endpoints reales de confirmación de matrícula y carrera con PermissionsGuard. La identidad de prueba se inyecta en el servidor. Las vistas previas sintéticas se preparan mediante BulkOperationsService.

## 23. Worker

Se ejecuta UserImportProcessor contra PostgreSQL local y se prueba el módulo Nest del worker. No se ejecutó un proceso BullMQ conectado a Redis. No se encontró un redis-server, Docker ni una distribución WSL utilizable.

## 24. Regresiones

La corrida completa en serie obtuvo 1462 pruebas aprobadas y 49 omitidas. Activities terminó con EPERM al limpiar su clúster temporal, por lo que el comando global devolvió error. La repetición aislada de Activities, integración de auditoría de importación, procesador y módulo del worker aprobó las 30 pruebas en cuatro suites. Pasaron TypeScript, ESLint, Prettier, los builds de backend y worker y git diff --check.

## 25. Limitaciones

Se conserva la política de conflictos, incluida la imposibilidad de trasladar a un usuario con carrera previa mediante este importador. Restan pruebas con Redis real, reinicio de un proceso independiente, mediciones a escala y la matriz completa de intercalaciones entre escritores.

## 26. Riesgos para AUDIT-2D

Distinguir resúmenes terminales de resúmenes por lote y de eventos por registro. Usar adhesión histórica al ámbito y considerar que una asignación de carrera puede tener origen nulo. Preservar la minimización en respuestas y filtros.

## 27. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** Quedan pendientes la prueba con Redis y reinicio de un worker independiente. Las pruebas PostgreSQL utilizaron exclusivamente clústeres locales desechables. No hubo cambios en NeonDB, despliegues, commits ni pushes.
