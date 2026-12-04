# AUDIT-2B.4 — Auditoría transaccional de asistencias

## 1. Resumen ejecutivo

Las operaciones académicas instrumentadas usan AuditService con el mismo EntityManager de la escritura. El historial combinado conserva su evidencia especializada y AuditLog contiene una referencia. Las importaciones conservan su correlación durable.

## 2. Estado inicial

Rama dev en 5bf8eaa, con índice limpio. El árbol ya contenía los cambios locales de las fases previas, incluidos los informes y la modificación local de .gitignore. Se leyeron AGENTS.md, AUDIT-1 y los cuatro informes de implementación. La regla local existente deja visibles los archivos de docs.

## 3. Inventario de escritores

AS representa /api/attendances/sessions/:idSession. Las rutas ordinarias pasan por AttendancesController. Los nombres de permisos corresponden a los decoradores existentes. Las transacciones y bloqueos de la tabla describen la implementación resultante.

| Ruta o proceso | Escritor | Identidad y permiso | Entidades, transacción y evidencia |
| --- | --- | --- | --- |
| POST /api/attendances/sessions | createSession → createSessionRecord | Auxiliar titular, attendance.session.create | Alta de sesión, TX propia. QR y combinado conservan bloqueo de matrícula auxiliar. |
| PATCH AS/qr y AS/geolocation | configureQr, configureGeolocation | Auxiliar titular, attendance.session.update | TX con bloqueo de sesión, cambios de configuración. |
| PATCH AS/activate, AS/open-now, AS/close, AS/cancel | activateSession, closeSession, cancelSession | Auxiliar titular, attendance.session.update | TX con bloqueo de sesión, ventanas y transiciones. |
| PATCH AS, PATCH AS/topic | updateSession, updateSessionTopic | Auxiliar titular, attendance.session.update | TX con bloqueo de sesión, fecha o metadata canónica, control de versión de metadata. |
| DELETE AS, DELETE AS/students/:idEnrollment | deleteSession, deleteAttendance | Auxiliar titular, attendance.session.delete o attendance.delete | TX con bloqueo de sesión. Conserva restricciones de evidencia y bajas autorizadas. |
| POST AS | saveAttendances, saveCombinedAttendances | Auxiliar titular, attendance.save | TX propia o del importador. Lote manual central y corrección combinada especializada con referencia. |
| POST AS/check-in, AS/qr-check-in | checkIn, qrAttempt | Estudiante elegible, attendance.check-in o attendance.qr.check-in | Bloqueo de sesión antes de validar ventana y escribir la marca. |
| POST AS/combined-challenge, AS/combined-check-in | combinedChallenge, combinedCheckIn | Estudiante elegible, attendance.qr.check-in | Sesión antes de autorizaciones. Emisión o reemplazo técnico sin evento académico. El consumo confirmado comparte TX con marca y ambas evidencias. |
| POST /api/attendances/import/:enrollmentId/:operationId/confirm | AttendanceImportService.confirm → createImportedManualSession/saveAttendances | Dueño de operación, permisos de importación existentes | BulkOperationsService.executeReady es propietario del manager y del resultado durable. Los escritores efectivos emiten la evidencia. |
| Mantenimiento periódico | AttendanceAuthorizationMaintenance.sweep | Servicio técnico | Advisory lock y bloqueo de sesión SKIP LOCKED. Elimina autorizaciones antiguas sin cambiar marcas ni historial. |
| Reports | ReportsService.update | Contexto de informe | El guardado unificado escribe AcademicReportDraft. El escritor de datos canónicos sigue siendo AttendancesService. |
| SQL, seeders y cascadas de matrícula | Escritores externos al servicio | Operador u otro dominio | Fuera del alcance de eventos centrales de esta fase. |

## 4. Sesiones

ATTENDANCE_SESSION CREATE registra fecha y modo persistidos. UPDATE registra configuración, activación, apertura, cierre, cancelación o edición efectiva. Las transiciones derivadas solo por reloj siguen siendo calculadas.

## 5. Asistencia manual

ATTENDANCE CREATE, UPDATE y DELETE registran cambios de marca. Se preservan la ausencia explícita y las reglas de ausencia implícita. La operación colectiva lee por conjuntos antes y después del upsert, bajo el mismo bloqueo. La auditoría filtra estados iguales.

## 6. QR

El check-in confirmado registra la marca con método QR. Las rutas de descubrimiento, los rechazos y la emisión de tokens carecen de mutación académica. Se conservan expiración y límites.

## 7. Geolocalización

Se registran radio, precisión admitida, configuración presente y señal de cambio del punto autorizado. Se compara la ubicación persistida dentro de la transacción y se excluyen los valores de coordenadas de la proyección. El check-in registra estado y método.

## 8. Modo combinado

El desafío y el consumo conservan su protocolo operativo. La confirmación y la corrección generan el evento especializado en el punto de escritura vigente. AuditLog registra REFERENCE con el ID de esa evidencia y sin estados duplicados.

## 9. Importaciones

Cada sesión nueva y cambio efectivo de marca utiliza el manager de executeReady, el usuario dueño y el OperationId. Reutilizar una sesión no produce un alta ficticia. El servicio de importación pasa contexto y conserva la reconciliación COMPLETED.

## 10. Eliminaciones

Una marca individual conserva su proyección previa. La baja de sesión conserva fecha, contexto, estado y cantidad de marcas borradas en un evento agregado. No existe cascada relacional hacia AuditLog. Se preservan las protecciones de sesiones con evidencia y la integridad del historial combinado.

## 11. Tema, actividad y Reports

Las ediciones parciales conservan el campo omitido y los conflictos 409 de metadatos. El cambio canónico emite un único evento bajo bloqueo. El borrador de presentación no escribe la sesión.

## 12. Arquitectura de AuditLog

AttendancesModule importa AuditModule. AttendanceAuditWrite adapta actores, contexto y estados de dominio a AuditService. Se utiliza la tabla existente de AUDIT-2A.

## 13. Coexistencia de evidencias

La referencia conserva el contrato histórico, los datos previos y la inserción transaccional especializada. Migrar a una evidencia unificada requeriría compatibilidad de datos, recrear el lector y preservar consumidores. Se eligió la referencia existente. La escritura fallida de cualquiera de las dos partes revierte la transacción.

## 14. Proyecciones anteriores y posteriores

Sesión conserva fecha civil, modo, estado, fechas operativas, tamaño del geofence y huellas de campos libres. Marca conserva estado, método y huella de observación. Las huellas permiten distinguir cambios sin replicar el texto. El estado operativo se evalúa con el mismo instante al comparar la sesión antes y después.

## 15. Actor y contexto

Los escritores reciben el ID autenticado de los controladores actuales. La importación conserva el dueño verificado. El contexto incluye sesión, matrícula auxiliar, materia, semestre, grupo disponible y matrícula del estudiante en eventos de marca.

## 16. Idempotencia

La clave se deriva de correlación, sesión, paso y matrícula. El lote comparte una correlación. Las importaciones conservan OperationId y el almacenamiento durable existente. Las peticiones HTTP ordinarias tienen correlaciones por invocación, sin una identidad durable común entre solicitudes.

## 17. Atomicidad

Se propagan los errores de persistencia de AuditLog. El registro de asistencia, las transiciones, la eliminación y la confirmación de importación se revierten en su transacción propietaria. Las escrituras centralizadas no crean transacciones ni savepoints adicionales.

## 18. Concurrencia

El orden habitual es sesión, filas de matrícula consultadas, marcas o autorizaciones según las dependencias del flujo, y evidencia. El modo combinado conserva sesión antes de autorización. La importación toma primero BulkOperation y matrícula auxiliar, como antes. El previo de la marca se captura después de bloquear la sesión. Edición y baja general se incorporan al bloqueo de sesión.

## 19. Privacidad

AuditLog excluye tokens, desafíos, coordenadas, precisión personal, distancias calculadas, IP, identificadores externos y textos libres en claro. El esquema valida campos permitidos y tamaño. El historial especializado mantiene su política vigente.

## 20. Pruebas unitarias

Se adaptaron los dobles de repositorio a un manager transaccional y se inyectó AuditService en los fixtures unitarios de Attendance. La comprobación unitaria focalizada aprobó 201 pruebas en siete suites. La evidencia persistida se verifica adicionalmente con PostgreSQL.

## 21. Pruebas PostgreSQL

Se añadieron verificaciones de rollback de importación y del modo combinado, proyección de QR y GEO, ausencia implícita y secuencia manual con no-op y eliminación de sesión. Se reutilizan las pruebas existentes de bloqueo y concurrencia. La corrida focalizada final aprobó 212 pruebas en cinco suites. Dos intentos anteriores registraron ETIMEDOUT al iniciar clústeres y EPERM durante su limpieza en Windows.

## 22. Integración HTTP

Los fixtures incluyen el flujo multipart de importación con pérdida de respuesta después del commit y reintento durable. Las suites QR y combinada ejercitan JWT y las restricciones HTTP existentes.

## 23. Regresiones y archivos

Código en services/attendances, modules/attendances y services/audit/audit-event.ts. Se actualizaron fixtures específicos de Attendance y CRUD. Se preservaron las reglas de asistencia, permisos, contratos HTTP y plantillas. TypeScript, ESLint, Prettier, las compilaciones de backend y worker y git diff --check pasaron. La suite completa con dos procesos aprobó 1296 pruebas y omitió 49. Las 157 fallas quedaron concentradas en tres suites PostgreSQL cuyos clústeres no se inicializaron o no pudieron limpiarse en Windows. Geolocalización y modo combinado aprobaron en la corrida focalizada en serie. La tercera suite, Auth REM-2, aprobó 31 pruebas y omitió una al repetirse en serie. El resultado de la corrida completa se conserva como fallido.

## 24. Métricas sintéticas

La prueba de ciclo manual mide la transacción de creación, el lote manual, el reintento equivalente, la corrección, las bajas y la edición de tema como un recorrido integrado. El recorrido completo tardó 180 ms en la repetición focalizada. No se midió por separado la latencia de cada operación ni la sobrecarga frente a una línea base.

## 25. Limitaciones

El bloqueo se limita a los escritores que usan el protocolo de sesión. Las bajas por cascada fuera de Attendance no tienen evidencia central de esta fase. El evento de baja agregada conserva el conteo, sin una copia de cada marca eliminada. Los hashes de campos libres sirven para comparar y no permiten reconstruir su valor.

## 26. Riesgos para AUDIT-2C

Coordinar la auditoría administrativa con la baja de matrícula y eventuales cascadas académicas. Mantener la autoridad del actor y la minimización en los nuevos dominios. Para AUDIT-3 queda la comprobación funcional del manejo del 409 en el frontend de ponderaciones.

## 27. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** Las verificaciones focalizadas confirmaron la evidencia transaccional. La corrida completa presentó incidencias de infraestructura de pruebas. Se utilizaron exclusivamente clústeres PostgreSQL desechables locales. Se preservó el índice de Git y no hubo despliegues ni acciones en NeonDB.
