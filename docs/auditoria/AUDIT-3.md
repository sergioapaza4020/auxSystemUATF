# AUDIT-3 — Validación integral de SIGAD UATF

## 1. Resumen ejecutivo

Validación ejecutada el 1 de diciembre de 2026 en `dev`. El informe distingue las pruebas automatizadas de la revisión de código y de las verificaciones operativas pendientes.

## 2. Estado inicial

`HEAD 5bf8eaa`, rama `dev` vinculada a `origin/dev`, 108 entradas en el árbol de trabajo e índice sin cambios preparados. El árbol incluía implementaciones y pruebas de las fases AUDIT anteriores, cambios en `.gitignore` y eliminaciones preexistentes de documentación. Se siguieron las instrucciones de `AGENTS.md`. Los informes `AUDIT-1` a `AUDIT-2D-UI-FIX` se usaron como antecedentes.

## 3. Alcance validado

Núcleo de escritura, dominios académicos y administrativos, importaciones, consulta restringida y consola. Evidencias principales en las suites citadas en la matriz. Los comandos usaron dependencias del repositorio. PostgreSQL se provisionó de forma desechable y los datos fueron sintéticos.

## 4. Matriz de trazabilidad

Los estados de las pruebas automatizadas se consolidan en la sección 20. La columna «Evidencia» indica la granularidad realmente cubierta, con los límites documentados abajo.

| Fase y operación | Evidencia | Validación cubierta |
| --- | --- | --- |
| 2A · `AuditService.record/recordMany` | `audit-event.spec.ts`, `audit-postgres.spec.ts` | Manager activo, commit y rollback, savepoints, colisiones, proyecciones y límites |
| 2B.1 · Grades CRUD individual | `individual-grades-audit.integration.spec.ts` | Usuario firmado, permisos, altas/ediciones/bajas, cero, no-op y escritura atómica |
| 2B.2 · Matriz e importación de notas | `grade-matrix.integration.spec.ts`, `grade-import.integration.spec.ts`, `individual-grades-audit.integration.spec.ts` | Antes/después bajo bloqueo, rollback de lote, replay durable, serialización, lotes de 501 |
| 2B.3 · Actividades, criterios, esquemas y asignaciones | `evaluation-audit.integration.spec.ts` | Creación, cambios de ciclo, transición lógica, 409, falla de auditoría, concurrencia con calificación |
| 2B.4 · Sesiones y registros de asistencia | Suites de `services/attendances` y auditoría combinada | Ciclo de sesión, registro individual y lotes, writer histórico y atomicidad |
| 2C.1 · Usuarios, roles, permisos, revocaciones y matrícula | `administrative-audit.integration.spec.ts`, suites de Users y recuperación | Cambios efectivos, relaciones, historial de ámbito, privacidad y rollback. Correo tiene un límite externo al commit |
| 2C.2 · Importación administrativa y trabajador | `import-audit.integration.spec.ts` | Repetición HTTP sin duplicados, rollback de carrera, reanudación por lote y resumen de fallo persistido |
| 2D · API de lectura | `audit-query.integration.spec.ts` | Revalidación de rol, detalle y contexto, listas acotadas, cursores, tiempos iguales y lectura histórica |
| UI-FIX · Consola, filtros y responsable | `AuditConsole.test.tsx`, `AuditContextDialog.test.tsx`, `AuditDiff.test.tsx`, `audit-log.service.test.ts` | Estados, paginación por cursor, fechas, contexto legible y respuesta mínima del responsable |
| Operación | Secciones 11–13 y 18 | Redis/BullMQ real y Docker bloqueados por entorno. Navegador autenticado pendiente |

## 5. Integridad transaccional

Se revisó el uso del `EntityManager` de la transacción de dominio y la exigencia de un QueryRunner activo. Las pruebas PostgreSQL fuerzan fallos de inserción en auditoría y consultan el cambio académico y el historial tras el rollback. Los lotes administrativos tienen un límite transaccional por lote y preservan los lotes que ya confirmaron. La entrega de correo queda fuera de PostgreSQL.

## 6. Concurrencia

Las pruebas cubren claves de calificación ausentes, actualizaciones y bajas concurrentes, importación frente a matriz, asignación concurrente de esquemas y escrituras de notas bajo bloqueo de esquema o actividad. En administración se ejercitan reemplazos de relaciones y doble revocación. El conjunto de pruebas cubre intercalaciones concretas y las aplica mediante transacciones independientes. Quedan fuera escrituras privilegiadas externalizadas y combinaciones operativas sin prueba reproducida.

## 7. Idempotencia

El núcleo distingue un replay equivalente de una colisión contradictoria bajo unicidad en PostgreSQL. En confirmaciones durables se recupera la operación confirmada con su identidad. Importación de notas comprueba respuesta ignorada y replay HTTP. El trabajador ejercita la reanudación de un lote pendiente en PostgreSQL. Las solicitudes HTTP sin identidad durable conservan su semántica por solicitud.

## 8. Seguridad

`controllers/audit/audit-query.controller.ts` expone solo `GET /api/audit-logs`, `GET /options`, `GET /:eventId/context` y `GET /:eventId` bajo la misma política de lectura. Las pruebas HTTP comprueban autenticación, rechazo de roles académicos y revocación de SUPERADMIN con JWT aún vigente. Las referencias se resuelven desde un evento autorizado. Las búsquedas usan parámetros y límites, los DTO reducidos delimitan los campos de salida y la API verifica los cursores. Las comprobaciones de alcance cubren acceso con identidades revocadas y relación ajena a la referencia registrada. Una futura apertura por ámbitos requiere una revisión de autorización separada.

## 9. Privacidad

La evidencia usa proyecciones por evento, conjuntos de relaciones canónicos y marcadores de cambios personales. En la consulta se comprueba la exclusión de digests y credenciales, respuesta mínima del responsable y diferencia entre usuario actor y usuario matriculado. Los nombres del contexto corresponden a entidades actuales y las referencias históricas se conservan en el evento. Antes de publicar, restringir accesos SQL y revisar qué datos se copian a logs, respaldos y observabilidad.

## 10. Frontend

La consola reutiliza filtros y calendarios del proyecto, mantiene intervalos del día local y paginación por cursor. Las pruebas verifican cambios de filtro y tamaño, avance y retroceso, cierre de diálogos, campos de contexto y estados vacíos y de error. La política de acceso sigue en el backend. El 409 del criterio referenciado se reproduce en el servicio con PostgreSQL tanto por una nota como por una actividad eliminada lógicamente. El ensayo comprueba que se preservan las filas y el número de eventos. También verifica el retiro sin referencias, el ID del criterio restante y la nueva evidencia. En frontend se revisó el flujo que traslada el mensaje de API al aviso y mantiene abierto el editor. Su comportamiento visual sigue pendiente.

## 11. Navegador

Se inició Next.js con una instancia temporal en 127.0.0.1:38161, sin destino de API remoto. Una solicitud HTTP anónima a la ruta de Auditoría devolvió 307 hacia /login. Se intentó abrir la ruta en el navegador integrado y se consultó la disponibilidad de otros navegadores. Ambas operaciones devolvieron «Local browser access is unavailable for this chat». La instancia temporal se detuvo. La revisión interactiva autenticada de la consola y del 409 requiere conectar el frontend con una API local sembrada y una sesión sintética. Quedan pendientes las comprobaciones visuales en 1366 × 768, 768 × 1024 y 375 × 812 en ambos temas.

## 12. PostgreSQL

PostgreSQL 16 local. `test/seeders-postgres.ts` crea un directorio temporal por instancia, usa un puerto efímero y comprueba host de bucle local, base, usuario, puerto y ubicación antes de continuar. Las suites destructivas del backend se ejecutaron en serie y el historial completo de migraciones pasó 3 pruebas por separado bajo `MIGRATION_TEST_PG_BIN`.

`1796313600000-CreateAuditLogs.ts` añade la tabla, restricciones e índices, sin sincronización automática. Su `down` elimina evidencia y requiere revisión explícita y respaldo. El arnés de migraciones verifica instalación sobre base vacía, segunda ejecución, correspondencia de entidades, reversión controlada y casos históricos de migración bloqueada con datos. Ninguna de esas comprobaciones certifica por sí sola la migración sobre un esquema de producción existente.

## 13. Redis/BullMQ

**BLOCKED** para ejecución real. La búsqueda local de `redis-server`, `redis-cli`, Docker y distribuciones WSL utilizables no proporcionó un servicio aislado. La suite de importación administrativa prueba reanudación de lote y recuperación durable en PostgreSQL con ejecución controlada del procesador. Falta verificar pausa y reinicio del proceso, recuperación de trabajos detenidos y deduplicación con Redis/BullMQ real.

## 14. Regresión académica

Las pruebas de dominio ejercitan cero, notas vacías, criterios archivados, esquemas y cálculo, concurrencia y cambios efectivos. La auditoría del esquema registra la causa sin emitir cambios derivados en `Grade`. Se conserva la distinción entre nota persistida y resultado calculado.

## 15. Compatibilidad Reports

La suite de backend incluye generación DSA y Final, borradores, permisos y flujos combinados. Es evidencia funcional sobre fixtures sintéticos. La descarga y la inspección visual de archivos DOCX en navegador quedan pendientes.

## 16. Compatibilidad REM-3

Las suites de autenticación y sesiones cubren sesiones múltiples, refresh y rotación, revocación y expiración. La evidencia administrativa representa revocación efectiva; una repetición de revocación no implica otro cambio. Se revisó la frontera del envío de correos de recuperación con la transacción administrativa.

## 17. Rendimiento

Mediciones sintéticas y de una sola corrida, sin línea base equivalente ni percentiles representativos de producción. Se usan las mediciones del núcleo, matriz y lectura por cursor producidas por las suites. El almacenamiento total incluye JSONB, espacio de tablas, índices y WAL, además del tamaño de fila. Una política de capacidad requiere volumen observado y retención institucional.

| Escenario sintético | Resultado local |
| --- | --- |
| Matriz 1 nota, mezcla / sin cambio | 34,0 / 17,2 ms |
| Matriz 50 notas, mezcla / sin cambio | 77,0 / 38,1 ms |
| Matriz 500 notas, mezcla / sin cambio | 518,6 / 166,5 ms |
| Tamaño medio de fila de auditoría de matriz | 339,7 bytes |
| Consulta de 500 registros por HTTP en 10 páginas | 790 ms en total; el plan inspeccionado usó el índice temporal |
| Creación y actualización de esquema con dos criterios | 17,9 / 31,0 ms |
| Edición de actividad | 31,8 ms |
| Ciclo sintético de asistencia | 134 ms |
| Escenario administrativo de cuenta | 273 ms |
| Núcleo, serialización de 101 eventos / inserción individual / lote de 100 | 6,3 / 8,4 / 169,5 ms |
| Tamaño de fila sintética del núcleo / evento serializado | 175 / 528 bytes |
| Reanudación sintética de importación administrativa | 705 ms |
| Importación de notas por HTTP, conflictos ignorados / sin cambios | 76,3 / 51,5 ms |

Como aproximación inferior a partir de la fila medida, 100 000 y 1 000 000 de filas equivalen a 34 y 340 MB decimales de datos de fila. El tamaño de otras familias puede variar. Faltan carga sostenida, perfiles p95/p99, línea base sin auditoría y volumen de WAL.

## 18. Docker

**BLOCKED** para ejecución real. `docker-compose.yml` declara PostgreSQL 18 Alpine, Redis 7.4 Alpine, backend, trabajador y frontend. `docker-compose.dev.yml` ajusta el entorno de desarrollo. Se revisaron servicios y dependencias. La configuración de cola de usuario define reintentos y backoff exponencial. El worker distingue fallos permanentes, agotamiento de reintentos y trabajos detenidos, con respaldo en el estado durable de la importación. Quedan sin probar imágenes, salud, migración sobre PostgreSQL 18, red entre contenedores y reinicio de worker. Los builds locales se registran aparte. Para producción, verificar TLS y destinos de PostgreSQL/Redis, identidad del worker, secretos de firma y transporte, orígenes permitidos, límites de conexión y la estrategia de ejecución de migraciones de CI. Usar valores aislados en la repetición del ensayo.

## 19. Defectos corregidos

El primer ensayo de migraciones reprodujo una aserción obsoleta. El bloqueo esperaba `CreateAuditLogs1796313600000`, pero el ejecutor protegió correctamente la migración más reciente, `TrackAdministrativeRecoveryCorrelation1796313660000`. Se corrigió la expectativa y se agregó una comprobación de que `audit_logs` sigue presente. La repetición con el ejecutable compilado pasó las tres pruebas. La política de reversión y las migraciones permanecieron intactas. La reproducción usa el arnés aislado con `MIGRATION_TEST_PG_BIN` como la ruta a los binarios PostgreSQL y `pnpm --filter aux-system-uatf-backend test --runInBand migrations-audit-postgres.spec`. El nuevo ensayo de evaluación se reproduce con el mismo comando para `evaluation-audit.integration.spec` y `ATTENDANCE_TEST_PG_BIN`. Se revisó el antecedente de fallos `EPERM` de Windows al eliminar archivos temporales. La ejecución en serie y los directorios separados reducen interferencias. `EPERM` por sí solo no identifica el proceso que retiene el archivo.

## 20. Pruebas

| Verificación | Estado | Evidencia |
| --- | --- | --- |
| Suite frontend completa | PASS | 129 archivos, 1 052 pruebas, ninguna falla |
| Suite backend completa en serie | PASS con suites condicionadas | 132 suites y 1 469 pruebas aprobadas, 6 suites y 49 pruebas omitidas, 0 fallas, 810 s. La cobertura omitida se registra por separado. |
| Historial completo de migraciones en PostgreSQL 16 | PASS | 3/3 en base vacía, CLI fuente y compilada, reejecución, paridad y reversión protegida |
| Suites PostgreSQL condicionadas adicionales | PASS con casos condicionados | 42 pruebas aprobadas en 4 suites de núcleo, informes, importación de notas y datos iniciales; 4 omitidas en ese comando, incluidas 3 de migración verificadas por separado y 1 de navegador Reports. |
| Criterios y ponderaciones en PostgreSQL 16 | PASS | 11/11 después de ampliar las aserciones de 409 y retiro sin referencias |
| TypeScript, ESLint y Prettier de ambos proyectos | PASS | Verificaciones por aplicación; revisión posterior de los dos archivos de prueba |
| Build backend y worker | PASS | Ambos terminaron con código 0 |
| Build Next.js | PASS en reejecución | El primer intento falló al resolver /_document. Se preservó y apartó la salida generada; el build desde salida limpia terminó con código 0 e incluyó la ruta de Auditoría. |
| Entrada anónima a Auditoría por HTTP local | PASS | 307 hacia /login; intento de navegador interactivo descrito en la sección 11 |
| Navegador autenticado, tamaños y temas | BLOCKED | El navegador local no está disponible en este chat |
| Redis/BullMQ y reinicio real | BLOCKED | Sin servicio local aislado disponible |
| Compose y PostgreSQL 18 | BLOCKED | Docker no disponible |
| Restauración de copia anonimizada | NOT RUN | Pendiente entorno de ensayo autorizado |
| Comprobación de diff | PASS | git diff --check |

La suite backend usó `pnpm --filter aux-system-uatf-backend test --runInBand --silent` con `ATTENDANCE_TEST_PG_BIN`. El ensayo de migraciones se ejecutó por separado con `MIGRATION_TEST_PG_BIN` y `MIGRATION_AUDIT_COMPILED=true`. Quedaron sin ejecutar 4 casos del conjunto backend después de las corridas separadas: navegador de Reports, autenticación en navegador, piloto combinado en navegador y límite de asistencia con Redis. El frontend se ejecutó con `pnpm --filter aux-system-uatf-frontend test --maxWorkers=2`. Los archivos de salida locales están en `work/audit3-pg`, `work/audit3-migrate-recheck`, `work/audit3-evaluation`, `work/audit3-pg-extra`, `work/audit3-be` y `work/audit3-fe`.

## 21. Riesgos residuales

- Confirmar recuperación real de BullMQ, incluyendo repetición tras commit y antes del acuse del trabajo.
- Validar Docker y PostgreSQL 18, además de la instalación sobre una copia anonimizada representativa.
- Verificar sesión autenticada, navegador, distribución visual, teclados y diálogos en tamaños y temas requeridos.
- Hacer ensayo de respaldo, recuperación y migración con evidencia histórica representativa. Una reversión destructiva de AuditLog requiere conservar el historial por otra vía.
- Confirmar plan de capacidad con datos y alertas medibles.

## 22. Decisiones institucionales

Definir custodios y accesos, retención, obligaciones de privacidad, archivado y restauración. Acordar quién aprueba una reversión destructiva, quién puede revisar historial administrativo y si se habilitarán exportaciones. Mantener la política actual hasta una aprobación explícita.

## 23. Checklist de producción

- [ ] Confirmar instalación con las imágenes y versiones del destino.
- [ ] Ensayar migraciones y restauración en una copia anonimizada, con respaldo verificable y política de conservación de AuditLog.
- [ ] Validar la consola autenticada, revocación, accesibilidad y temas en navegador.
- [ ] Validar Redis/BullMQ, reinicio de trabajador, reconciliación y deduplicación con trabajos sintéticos.
- [ ] Revisar roles SQL de aplicación, migración, lectura y mantenimiento. Comprobar permisos efectivos y cambios privilegiados.
- [ ] Confirmar métricas, límites, alertas, responsables operativos y respuesta ante fallos de auditoría.
- [ ] Aprobar retención, privacidad, respaldos y ventana de migración.
- [ ] Obtener autorización institucional para publicación futura.

## 24. Archivos modificados

- `docs/auditoria/AUDIT-3.md`
- `apps/backend-nest/src/database/migrations-audit-postgres.spec.ts`
- `apps/backend-nest/src/services/grade-schemes/evaluation-audit.integration.spec.ts`

Las salidas de validación quedaron en la carpeta de trabajo local `work/audit3-*`. Se preservaron los cambios preexistentes. No se realizaron despliegues, cambios en NeonDB, commits ni pushes.

## 25. Veredicto final

**VALIDACIÓN INCOMPLETA.** No recomendar publicación con Redis/BullMQ, contenedores y navegador autenticado pendientes. La evidencia reproducible de PostgreSQL y de las suites automatizadas se detalla en la sección 20.
