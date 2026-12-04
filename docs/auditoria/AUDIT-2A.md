# AUDIT-2A — Núcleo transaccional de auditoría

## 1. Resumen ejecutivo

Se incorporó un escritor de auditoría reutilizable para el backend de SIGAD UATF. Conserva actor, objeto, contexto y diferencias proyectadas, con unicidad en PostgreSQL. Su uso requiere el manager de la transacción que controla el llamador. La integración por dominio corresponde a AUDIT-2B y AUDIT-2C.

## 2. Auditoría inicial

Rama `dev`, revisión `5bf8eaa`. El índice estaba limpio. Existían una modificación local de `.gitignore` y documentación sin seguimiento en `docs/`, incluido AUDIT-1. La modificación previa quitaba la regla `/docs`, por lo que ambos informes son visibles para Git. Se preservaron esos cambios sin preparar archivos. Se revisaron AGENTS.md, AUDIT-1, datasource, TypeORM, guards, BulkOperationsService.executeReady, entidad e historial combinado, y el helper de PostgreSQL aislado.

## 3. Arquitectura implementada

AuditModule registra AuditLog vía TypeOrmModule.forFeature, exporta AuditService y está registrado en AppModule. El datasource de migraciones descubre ambos archivos mediante sus globs existentes. El worker podrá importar AuditModule al instrumentar su dominio. El servicio expone una operación de escritura con resultado tipado.

## 4. Archivos

Rutas relativas a `apps/backend-nest/src`.

- `app.module.ts` registra el nuevo módulo.
- `modules/audit/audit.module.ts` declara la integración Nest.
- `entities/audit/audit-log.entity.ts` representa la persistencia.
- `database/migrations/1796313600000-CreateAuditLogs.ts` aporta el esquema.
- `services/audit/audit-event.ts` define contrato y proyecciones.
- `services/audit/audit.service.ts` implementa el escritor.
- `database/migrations-audit-postgres.spec.ts` comprueba el bloqueo del rollback de la nueva migración más reciente.
- `services/audit/audit-event.spec.ts` y `services/audit/audit-postgres.spec.ts` verifican contrato y persistencia.
- Este informe está en `docs/auditoria/AUDIT-2A.md`.

## 5. Entidad y migración

`audit_logs` tiene PK UUID con `gen_random_uuid()`, versión y `timestamptz` con `statement_timestamp()`. La fecha representa inserción, no orden de commit. PostgreSQL conserva un instante absoluto. Usar fecha e ID para ordenar. Actor, contexto y referencia de asistencia usan enteros compatibles con las entidades de origen. El ID de entidad se canoniza a texto desde entero positivo o UUID. Correlaciones son UUID. Proyecciones y metadata son JSONB. Índices por fecha/ID, entidad/ID/fecha/ID y actor/fecha/ID. Los índices ascendentes admiten recorrido inverso. Las restricciones de integridad comprueban resultado, actor, forma del evento, objetos JSON y contexto. Las claves históricas carecen de FK de dominio. La migración es aditiva. Su down exige transacción, bloquea la tabla y solo la elimina si está vacía. Forzar un borrado tras usar el historial destruiría evidencia histórica.

## 6. Contrato AuditService

`await auditService.record(manager, event)` devuelve `INSERTED` o `REPLAYED` con eventId, o `NO_CHANGE`. CREATE, UPDATE, DELETE y REFERENCE admiten CONFIRMED y tienen forma de snapshots definida. RESULT admite REJECTED, FAILED y PARTIAL, sin snapshots. Cualquier resultado requiere el manager activo. El contrato de captura de rechazos después del rollback queda para las integraciones. Un INSERTED es provisional hasta el commit exterior.

## 7. EntityManager

Se exige `manager.queryRunner` con `isTransactionActive`, no liberado y asociado al mismo manager. El servicio no abre otra conexión, no inicia una transacción ni hace commit. TypeORM informa estado local del runner. La validación no puede comprobar que el llamador haya mutado sus datos con ese manager, que el snapshot previo se haya leído bajo el bloqueo correcto ni que el commit vaya a completarse.

## 8. Actor y contexto

USER requiere ID positivo y admite rol y ejecutor técnico. SERVICE requiere ejecutor del catálogo. UNKNOWN se admite en resultados no confirmados. Obtener identidad de JWT validado, backend, dueño persistido o identidad técnica autorizada. Los adaptadores futuros validarán atribución y permisos. No derivar actor de DTO ni del contenido de Redis. Contexto académico opcional por facultad, carrera, materia, semestre, grupo, matrícula y sesión de asistencia. La proyección de Enrollment admite grupo anterior y nuevo. El módulo se deriva del tipo de recurso. El interceptor de asistencia genera su propio requestId para rutas seleccionadas. El núcleo preserva el identificador que recibe y deja su propagación a la fase que integre esos caminos.

## 9. Antes y después

Cada tipo del catálogo inicial define propiedades y validadores. Los decimales se convierten a texto canónico sin coerción binaria adicional. Las fechas con zona y los Date válidos se guardan en ISO UTC. Los conjuntos de IDs se ordenan y deduplican. Las listas ordenadas conservan posición y repeticiones. Ausente, null, cero, falso y vacío permitido conservan significado. Un UPDATE equivalente no inserta una fila ni reserva la clave idempotente.

## 10. Validaciones y límites

Objetos planos con propiedades explícitamente permitidas, sin objetos JSON anidados ni texto libre de usuario. Hasta 512 IDs por arreglo y 8 KiB UTF-8 entre ambos snapshots y metadata. Cada proyección admite únicamente los campos de su catálogo y metadata admite tres campos. Etiquetas y códigos son enums. UUID canónico de 36 caracteres y enteros PostgreSQL de 32 bits. Los decimales admiten hasta 15 dígitos enteros y 10 fraccionarios, evitando exponentes y números no finitos. El límite de lote no forma parte de record, que recibe un evento. Elegir tamaños de lote en los dominios según parámetros, latencia, volumen y duración de bloqueo.

## 11. Idempotencia

`idempotencyKey` es un UUID global obligatorio. El llamador debe persistirlo o derivarlo de una identidad durable de operación, paso lógico, tipo y clave del recurso mediante una codificación sin ambigüedad. Debe reutilizarse en reintentos del mismo hecho. `operationId` puede repetirse para todos los cambios de un lote. El INSERT maneja solo la restricción nombrada de idempotencia. Si ya existe, compara el contenido validado y devuelve el ID original o lanza AuditIdempotencyConflictError. Se conserva el requestId del primer intento aunque los siguientes usen otro. CorrelationId, operationId y contenido del hecho deben permanecer estables. Al recibir REPLAYED, la aplicación debe reconciliar la operación de negocio y evitar repetir la mutación.

## 12. Concurrencia

PostgreSQL arbitra la clave única. En READ COMMITTED el SELECT posterior al INSERT en conflicto puede observar al ganador. En REPEATABLE READ o SERIALIZABLE el núcleo propaga cualquier error de PostgreSQL que requiera reintentar toda la transacción. Coordinación de filas existentes, claves nuevas y reintentos de dominio corresponde al llamador.

## 13. Atomicidad

El dominio bloquea, captura el antes, modifica, proyecta el después y llama a record con el mismo manager. Los errores de validación, conflicto e inserción deben salir del callback de transacción para que el propietario revierta. SQL conserva evidencia y negocio en la misma frontera, incluidos savepoints. Capturar y descartar un error de aplicación dentro del callback invalidaría esta garantía contractual.

## 14. Privacidad y protección

Se rechaza cualquier campo extra y se normaliza por reglas de tipo. No se aceptan proyecciones de tokens, hashes, cookies, headers, secretos, binarios, archivos o cuerpos HTTP. El llamador debe producir IDs de correlación propios y suministrar datos de dominio aprobados. En producción configurar propietario de esquema separado, rol escritor con INSERT y SELECT mínimo para RETURNING/verificación idempotente, rol lector autorizado y privilegios de retención segregados. Restringir UPDATE y DELETE. El esquema no altera los roles actuales. Propietarios y administradores privilegiados mantienen capacidad de mutación. No se definió purga ni plazo institucional.

## 15. AttendanceAuditEvent

El historial combinado conserva su implementación y endpoint. REFERENCE admite ID entero de la evidencia especializada, sin snapshots, y tiene una restricción que impide más de una referencia central al mismo registro. Recuperar/verificar esa evidencia será responsabilidad de la integración futura. El núcleo no consulta el historial combinado.

## 16. Pruebas

Pasaron 25 pruebas unitarias y 9 de PostgreSQL. La suite usa una tabla sintética y verifica metadatos sin diferencias, commit conjunto, rollback por fallo SQL, rechazo de manager inactivo, savepoints, deduplicación, colisión contradictoria, espera real entre conexiones y referencia única de asistencia. El helper inicia un clúster PostgreSQL 16 en loopback, usa credenciales efímeras y verifica directorio, puerto, usuario y base. Habilitar la suite con `AUDIT_TEST_PG_BIN` apuntando al directorio de binarios PostgreSQL en Windows y ejecutar `pnpm --filter aux-system-uatf-backend test --runInBand src/services/audit`. El intento inicial en sandbox presentó fallos de initdb y createdb. Con un directorio temporal corto en el workspace y de forma autorizada fuera del sandbox se pudo usar el clúster aislado.

La primera corrida completa fuera del sandbox reportó 1460 pruebas aprobadas, una fallida y cuatro omitidas. La falla detectó una diferencia de metadatos en la PK UUID, corregida declarando la columna como UUID generado en TypeORM. La corrida completa posterior perdió su sesión de ejecución antes de emitir resultados, por lo que no se contabiliza como aprobada.

Tras la corrección, las dos suites de compatibilidad de migraciones y persistencia combinada pasaron las 93 pruebas focalizadas. Incluyeron el ejecutor compilado, las comprobaciones de esquema y el bloqueo de rollback de AuditLog. La corrida completa anterior también cubrió Attendance combinado HTTP, Grades, GradeScheme, BulkOperations, Auth/Sessions y Reports. Redis y la descarga con navegador quedaron fuera de la ejecución habilitada.

Pasaron TypeScript sin emisión, lint, Prettier y los builds de API y worker. Las pruebas de UI y el frontend quedan fuera de esta fase.

## 17. Rendimiento inicial

En PostgreSQL 16 local se normalizaron y serializaron 101 eventos en 8,41 ms. Un INSERT con commit tomó 14,14 ms y 100 INSERT en una transacción tomaron 195,34 ms. Tamaño promedio de fila de 175 bytes según pg_column_size y 528 bytes para el JSON canónico del fixture. Los tiempos de almacenamiento incluyen la transacción y el recorrido de la aplicación. Es una muestra local de datos sintéticos para orientar decisiones de integración. No se usa como objetivo de producción.

## 18. Limitaciones

Las proyecciones iniciales son el contrato básico. La cobertura funcional, autorización de consulta y privilegios desplegados requieren siguientes fases. La prueba aislada no representa Neon ni costos de red y WAL de producción. El caso de carga repite llamadas a record y no representa una futura API de inserción set-based.

## 19. Riesgos para AUDIT-2B

Integrar todos los caminos de notas con un protocolo de bloqueo compartido. Preservar la evidencia combinada con referencia en vez de volver a escribir snapshots. Reconstruir actor desde metadatos durables en worker. Medir contención QR y definir proyecciones completas de los dominios antes de habilitarlas.

## 20. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** El núcleo y las regresiones que detectaron la diferencia de esquema pasaron en PostgreSQL aislado. La última corrida completa quedó sin resultado por pérdida del ejecutor. La integración progresiva queda en AUDIT-2B y AUDIT-2C. Se conservó AttendanceAuditEvent y no se realizó ningún despliegue, cambio en NeonDB, commit ni push.
