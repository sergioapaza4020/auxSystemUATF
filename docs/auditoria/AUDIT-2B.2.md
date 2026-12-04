# AUDIT-2B.2 — Auditoría de calificaciones masivas e importaciones

## 1. Resumen ejecutivo

La matriz y la confirmación de importaciones registran cada alta o actualización efectiva de una nota en la misma transacción PostgreSQL. El núcleo conserva el actor autenticado, la clave académica y las proyecciones anteriores y posteriores. Las notas equivalentes mantienen su confirmación en la respuesta sin generar evidencia adicional.

## 2. Auditoría inicial

Rama dev, revisión 5bf8eaa e índice limpio. Se conservaron las modificaciones locales de .gitignore, AUDIT-2A y AUDIT-2B.1, incluidos los archivos todavía sin seguimiento. La modificación previa de .gitignore permite que Git vea docs. Se revisaron AGENTS.md y los tres informes de referencia, la entidad AuditLog, su migración, los servicios, controladores, pruebas y clientes frontend de calificaciones.

## 3. Arquitectura existente

PATCH /api/grades/bulk/:idEnrollment exige los permisos efectivos de creación y edición y devuelve las notas confirmadas. POST /api/grades/import/:enrollmentId/:operationId/confirm usa dueño, contexto, tipo, READY, expiración y snapshot. BulkOperationsService.executeReady ejecuta todo con SERIALIZABLE y conserva el resultado confirmado en los metadatos de COMPLETED. Los consumidores frontend usan las filas de la matriz y el resumen de importación.

## 4. Cambios en saveBulk

Se conservan autenticación, reglas académicas, límite 1000 y respuesta. Tras validar la solicitud, se toman bloqueos por clave y se leen las filas previas por conjunto. Se ejecuta un upsert para las filas candidatas y se obtiene la proyección efectiva mediante RETURNING. El predicado de actualización limita el conflicto a IDs que la lectura previa bloqueó. Una fila aparecida fuera del protocolo provoca un conflicto de la operación en vez de atribuir un CREATE o UPDATE sin un previo fiable.

## 5. Cambios en GradeImportService

El importador pasa el OperationId durable a saveBulk y ordena las celdas resueltas antes de cortar los lotes de 500. Mantiene la validación del preview, la creación de actividades, los modos y el resumen. Un único manager cubre todos los lotes y el estado terminal. La confirmación vuelve a consultar el estado durable si hay un conflicto con otra confirmación completada. Se puede recuperar el resultado después de perder la respuesta HTTP.

## 6. Previos y proyecciones

Una consulta parametrizada une las claves recibidas con Grade y usa FOR UPDATE OF grade. Antes y después incluyen matrícula, actividad, criterio almacenado y decimal persistido. Se conserva el criterio real de una nota existente aunque difiera del criterio del lote. El contexto contiene materia, semestre, grupo y matrícula, con la matrícula auxiliar en la metadata permitida. Los eventos usan el mismo catálogo GRADE que las operaciones individuales.

## 7. Protocolo de bloqueo

Las altas individuales con actividad y los lotes toman el mismo bloqueo asesor transaccional de dos enteros, por matrícula negativa y actividad. La lectura con bloqueo de filas existentes se hace después de las claves, con orden ascendente matrícula/actividad. Matrices validan contexto primero. Importaciones toman primero BulkOperation y Course, en el orden existente, y después las celdas, con orden global entre lotes. UPDATE y DELETE individuales mantienen bloqueo de una fila Grade, sin solicitar después una clave asesora. El índice único parcial continúa siendo la última protección de la clave no nula.

Matriz e importación reintentan la transacción completa hasta tres intentos ante SQLSTATE 40001 o 40P01. Las importaciones vuelven a validar la vista previa en cada intento. Si el nuevo estado contradice el preview se conserva el conflicto, con indicación de generar otro preview. El callback importado usa su manager y no reintenta un lote aislado.

## 8. Clasificación

| Resultado | Comportamiento |
|---|---|
| CREATE | Clave ausente y fila devuelta por PostgreSQL. Before null. |
| UPDATE | Fila previa bloqueada y cambio retornado. |
| UNCHANGED | Igualdad con la escala NUMERIC(5,2) en PostgreSQL. La nota se devuelve a partir de la lectura previa. |
| SKIPPED | Conflicto ignorado por solo-altas o conservado por el plan. Sin evidencia de modificación. |
| REJECTED | Error o rollback. Sin evidencia confirmada. |

Los conteos de importación mantienen el significado del plan y pueden incluir notas procesadas sin cambio. La matriz conserva la forma y el orden de las filas solicitadas. Una colisión inesperada en solo-altas puede reducir las filas devueltas por PostgreSQL. La confirmación conserva su validación anterior y revierte si falta una fila que el plan esperaba guardar.

## 9. Atomicidad

AuditService.recordMany recibe el mismo manager y extiende el escritor existente para insertar por conjuntos. Los fallos de evidencia se propagan a la transacción. En una importación revierten todas las notas, las actividades nuevas, los eventos de los lotes anteriores y el estado IMPORTING. El estado vuelve a READY según el contrato existente.

## 10. Idempotencia

La clave versionada se obtiene de un hash sobre correlación, paso lógico de confirmación, matrícula y actividad, representado como UUID. El lote rechaza claves repetidas en su propia entrada. La restricción de AUDIT-2A resuelve conflictos persistidos y una sola lectura por conjunto permite verificar equivalencia o señalar contenido contradictorio. La reconciliación de una importación COMPLETED devuelve el resumen anterior y evita un segundo upsert. Los reintentos rollback-safe pueden asignar nuevos IDs de actividad cuando la anterior nunca se confirmó.

## 11. Correlación y privacidad

La matriz crea una correlación por invocación y la mantiene durante reintentos internos. La importación usa su OperationId como correlación durable. El actor proviene de CurrentUser y el servicio escritor emite todos los eventos. Quedan fuera de la evidencia R.U., C.I., nombres, cookies, tokens, cuerpos y datos de Excel en bruto.

## 12. Compatibilidad con AUDIT-2B.1

Se preservan permisos, reglas de nota, respuesta y transacciones individuales. CREATE con actividad se suma al protocolo de claves ausentes. Se comparten los bloqueos de fila para UPDATE y DELETE, y la adquisición de la fila antes de capturar el previo. La clave por componente sin actividad queda en su espacio asesor anterior.

## 13. Rendimiento

Por lote se usan dos arreglos para adquirir las claves y tres para seleccionar previos, con una consulta por conjunto para cada paso. Hay hasta un upsert de notas y un INSERT de auditoría, más una lectura por conjunto solo ante colisiones de idempotencia. El límite de auditoría es 1000 eventos por llamada, con los límites de payload por evento del núcleo. La importación conserva su tamaño de lote de 500 y la matriz su máximo de 1000. Las métricas corresponden a PostgreSQL 16 local y datos sintéticos. No representan latencia de producción ni existe una línea base equivalente en esta ejecución.

| Celdas | Alta o mezcla con cambios | Repetición equivalente | Eventos del primer guardado |
|---|---:|---:|---:|
| 1 | 33 ms | 12 ms | 1 |
| 50 | 50 ms | 20 ms | 50 |
| 500 | 299 ms | 116 ms | 500 |

La fila de AuditLog midió en promedio 340 bytes en el conjunto de 500 celdas. Una confirmación HTTP con conflicto ignorado tomó 74 ms y una confirmación de sobrescritura sin cambio tomó 44 ms sin contar el preview. Las cifras incluyen la transacción. No se instrumentaron tiempos internos de lectura, escritura y auditoría por separado.

## 14. Pruebas unitarias

Los fixtures de matriz cubren mezclas, límites, duplicados de entrada, permisos, actor, contexto, correlación única por lote y propagación de errores. Verifican que las notas equivalentes estén presentes en la respuesta sin ejecutar upsert.

## 15. Pruebas PostgreSQL

El helper del repositorio verifica el destino desechable en loopback y aplica las migraciones a su clúster. Hay pruebas de lote mixto, cero, operación equivalente, rollback SQL, importaciones concurrentes, matriz concurrente con importación y escrituras concurrentes matriz contra CREATE, UPDATE, DELETE y otra matriz. En los casos de bloqueo se verifica espera entre conexiones mediante pg_blocking_pids. El conflicto SERIALIZABLE fuerza la revalidación de la vista previa antes de permitir otro intento.

## 16. Pruebas HTTP

Las pruebas de matriz comprueban filas y evidencia sin duplicar al repetir un lote equivalente. Las de importación ejercitan multipart, preview, confirmación, permisos y reconciliación. Un interceptor exclusivo de prueba destruye la respuesta después de que la confirmación retorna desde el servicio. El cliente vuelve a usar el mismo OperationId y obtiene el resultado durable con un solo evento por nota. Los fixtures de estos endpoints inyectan identidad sintética y ejecutan el guard de permisos real.

## 17. Regresión y archivos

Se modificaron GradesService, GradeImportService, AuditService, el helper de coordinación de notas y los fixtures de calificaciones individuales, matriz e importación. La migración de AUDIT-2A proporciona el esquema. Se preservaron las fórmulas, GradeScheme, plantillas Word y clientes frontend.

La corrida focalizada final aprobó 196 pruebas en 18 suites y omitió una prueba opcional de navegador. Pasaron TypeScript, lint, Prettier, los builds del backend y worker y git diff --check. En corridas amplias solapadas, Windows devolvió tiempos de espera en initdb y errores EPERM al limpiar algunos clústeres. La ejecución completa por separado con dos procesos terminó con 1483 pruebas aprobadas, ninguna falla y cuatro pruebas opcionales omitidas en 134 suites. Incluyó Attendance combinado, Reports y el historial de migraciones.

## 18. Limitaciones

El UUID de una matriz directa carece de identidad durable entre solicitudes HTTP. La reconstrucción del historial cubre los escritores de notas instrumentados, con protección de unicidad y conflicto frente a una clave nueva inesperada. Los trabajos externos y los borrados por cascada no quedan registrados por este servicio.

## 19. Riesgos para AUDIT-2B.3

Coordinar la captura con cambios de actividad y de criterio, especialmente archivado, estado y bajas con cascada. Preservar la precedencia Course antes de las claves de notas cuando ambas se necesiten. Mantener el mismo manager y correlación para cambios relacionados, con proyecciones específicas para cada dominio.

## 20. Veredicto

**IMPLEMENTADO Y VERIFICADO.** El alcance comprende las escrituras de matriz y confirmación de notas. Toda verificación PostgreSQL se limita a clústeres sintéticos locales. No hubo acciones sobre NeonDB, despliegues, commits ni pushes.
