# AUDIT-2B.1 — Auditoría de calificaciones individuales

## 1. Resumen ejecutivo

Alta, edición y borrado individual registran evidencia de dominio en la misma transacción PostgreSQL que escribe la nota. La matriz e importación conservan sus caminos actuales. El historial describe los valores realmente persistidos y omite actualizaciones equivalentes.

## 2. Estado inicial

Rama dev, revisión 5bf8eaa, índice vacío. Se preservaron las modificaciones previas de .gitignore, AppModule y la prueba histórica de migraciones. También se preservaron los archivos sin seguimiento de AUDIT-2A y los informes previos. La regla local preexistente de .gitignore permite que Git vea docs. Se revisaron AGENTS.md, AUDIT-1, AUDIT-2A, auditoría, entidades, transacciones y fixtures de Grades.

## 3. Contratos de Grades

| Operación | Ruta | Permiso |
|---|---|---|
| Alta | POST /api/grades | grade.create |
| Edición | PATCH /api/grades/:idGrade | grade.update |
| Borrado | DELETE /api/grades/:idGrade | grade.remove |

GradesController sigue pasando el idUser autenticado. El contrato de respuesta conserva Grade en alta/edición y el mensaje existente en borrado. PATCH sigue editando únicamente score. Las lecturas conservan sus respuestas.

## 4. Integración con AuditService

GradesModule importa AuditModule. GradesService usa su escritor para CREATE, UPDATE y DELETE de entidad GRADE con resultado CONFIRMED y origen HTTP. Reutiliza la tabla, las restricciones de idempotencia, las proyecciones y la comparación de AUDIT-2A. EnrollmentsService admite el manager del llamador para ejecutar con él la misma comprobación de acceso.

## 5. CREATE

Se conserva validación de rango, matrícula, criterio, pertenencia y actividad. Tras guardar, se usa el ID definitivo y se relee selectivamente el valor persistido para after. Before es null. El índice parcial arbitra colisiones para una actividad. Se conserva la respuesta de conflicto.

## 6. UPDATE

Se bloquea la fila Grade y se lee su estado dentro de la transacción. Se conserva la prohibición de editar criterios archivados. La auditoría obtiene el valor previo de esa lectura y el nuevo de PostgreSQL. Se mantiene la respuesta original de save, incluso si el valor de entrada necesitó redondeo a la escala de almacenamiento.

## 7. DELETE

Se bloquea la nota y se captura la proyección previa antes de remove. El evento conserva el ID original aun cuando TypeORM lo borra de la instancia en memoria. After es null. La evidencia persiste tras el borrado físico porque AuditLog carece de FK hacia Grade.

## 8. Actor y contexto

Actor USER con el ID JWT validado que provee el controlador. Se guardan matrícula, materia, semestre y grupo cuando se conocen. Se incluyó assistantEnrollmentId como metadata entera permitida exclusivamente para GRADE cuando existe un auxiliar asociado al esquema. Ese ID describe el esquema y puede ser distinto de la identidad del actor. Facultad y carrera son opcionales y quedan vacías si el contexto directo no las atribuye de forma inequívoca.

## 9. Proyecciones

Before y after usan score, enrollmentId, activityId y criterionId. AuditLog.entityId contiene el ID de la nota. La consulta de auditoría selecciona columnas escalares. La evidencia excluye datos nominales, C.I., R.U., objetos de entidad, cuerpos HTTP y credenciales.

## 10. Cero y null

Score es NUMERIC(5,2) no nulo y el dominio exige un número de 0 a 100. Cero se registra como decimal canónico '0'. El núcleo diferencia cero de null, y null expresa ausencia de snapshot en alta/borrado o ausencia de actividad. El PATCH con score null mantiene el rechazo del servicio. Los cambios que redondean al mismo valor persistido se omiten mediante la comparación de AUDIT-2A.

## 11. Atomicidad

Cada servicio posee el callback transaccional y usa su manager para acceso, escritura y registro. Un fallo de validación, persistencia o auditoría sale del callback. El evento solo es visible tras el commit. Se conservan respuestas existentes y no se agregan logs de notas.

## 12. Concurrencia

UPDATE y DELETE toman un bloqueo pesimista solo sobre Grade antes de capturar el estado. Orden de esta fase: fila Grade, escritura académica, inserción de evidencia. CREATE con actividad se arbitra por UQ_grade_enrollment_activity. CREATE por componente, cuyo activityId es null, toma un lock asesor de transacción por matrícula y criterio antes de revisar duplicados. Esa ruta supone READ COMMITTED, el aislamiento por defecto, y cooperación de sus escritores. Las rutas individuales toman una sola clave o fila de Grade por operación. La evidencia se escribe al final.

Los upserts masivos compiten por el índice o el bloqueo de la fila existente bajo PostgreSQL. Pueden modificarla antes o después de una operación individual y dejar intervalos de historial sin registrar. El lock asesor de componente solo coordina escritores que lo utilicen. La matriz y la importación no escriben componentes sin actividad en la implementación actual. La coordinación completa con cambios concurrentes de relaciones académicas o escritores externos queda fuera de esta fase.

## 13. Idempotencia

Los endpoints individuales carecen de un identificador durable de operación. Cada invocación crea un UUID interno que comparte correlación y clave de su único hecho. La unicidad de AuditLog protege ese hecho dentro de la operación. Dos solicitudes pueden representar dos cambios legítimos aunque repitan la transición. El UUID interno no ofrece deduplicación entre solicitudes. Una POST duplicada se rige por el conflicto académico existente y un PATCH repetido sin cambio no agrega evidencia.

## 14. Permisos

Se conservaron los tres decoradores y las validaciones de matrícula propia o administrada, criterio, actividad y ámbito del auxiliar. El actor proviene del contexto validado, con independencia de la matrícula objetivo. No se agregaron permisos ni rutas.

## 15. Pruebas unitarias

Los fixtures de Grades verifican el manager y las proyecciones entregadas al escritor, actor, nota persistida, conflictos de creación y errores que no generan evidencia. Verifican que remove conserve el ID y la nota previa y propague un fallo de auditoría. Las pruebas existentes de controlador, matriz y cálculo se conservan.

## 16. PostgreSQL aislado

Ocho pruebas nuevas pasaron con PostgreSQL 16 y datos sintéticos. El helper valida el directorio del clúster, host de loopback, usuario, puerto y base, y aplica las migraciones en ese destino. La prueba HTTP usa JWT firmado, estrategia y guards del repositorio, con control de sesión sustituido por un proveedor de prueba. Comprobó persistencia, respuestas de permisos, duplicidad, actividad, metadata, cero, cambios equivalentes y borrado. Las tres mutaciones revierten al fallar el INSERT del evento por restricción SQL. Las pruebas usan conexiones independientes y pg_blocking_pids para confirmar la espera durante dos actualizaciones, actualización contra borrado y creación simultánea de actividad y componente.

## 17. Regresiones y archivos

Cambios en GradesModule, GradesService, EnrollmentsService y la lista permitida de metadata de audit-event.ts. Se ajustó la inyección en los fixtures de Grades, matriz, importación y actividades. Se añadió individual-grades-audit.integration.spec.ts y se ampliaron individual-grades.spec.ts y grade-matrix.spec.ts. La suite de importación conserva el flujo preexistente. No hubo migración nueva en esta fase.

La suite completa de backend con PostgreSQL aislado aprobó 1473 pruebas en 133 suites. Quedaron cuatro pruebas opcionales sin ejecutar, una de Redis y tres de navegador. La corrida focalizada de auditoría, Grades, importación, matriz, autorización y Reports aprobó 112 pruebas y omitió una de navegador. Reports verificó ambas descargas oficiales, la preservación del borrador, el cálculo académico compartido y el cero registrado. El último ajuste devolvió la validación de rango de CREATE a su posición anterior a la apertura de la transacción. Las 43 pruebas focalizadas de Grades pasaron tras ese ajuste.

Pasaron TypeScript, lint, Prettier, build del backend, build del worker y git diff --check. La verificación se realizó sobre backend en localhost. Frontend y plantillas DOCX quedan fuera del alcance.

## 18. Limitaciones

Auditoría cubre únicamente las escrituras explícitas de esos endpoints. Borrados por cascada, scripts y caminos masivos quedan fuera. Materia y semestre reflejan lo visible durante la captura de la nota. Se evita bloquear el catálogo para este fin. La deduplicación entre solicitudes HTTP requiere un contrato futuro y queda pendiente.

## 19. Riesgos para AUDIT-2B.2

Compartir la proyección GRADE, matrícula/criterio/actividad y el contexto calculado por el dominio. Ordenar claves de matrícula y actividad antes de bloquear lotes. Para claves ausentes, definir coordinación compatible con CREATE y con el índice parcial, y validar en importación SERIALIZABLE con reintento completo. Obtener anteriores por conjuntos y nuevos mediante RETURNING o relectura selectiva. La identidad durable deberá distinguir operación, paso y clave de la celda. Insertar evidencia en lotes dentro de la transacción que hace el upsert y conservar la semántica de skip de importación. La cobertura de matriz y reportes no acredita trazabilidad de sus cambios masivos.

## 20. Veredicto

**IMPLEMENTADO Y VERIFICADO.** Las tres operaciones individuales están instrumentadas y verificadas en PostgreSQL aislado. La coordinación completa y la cobertura de auditoría de los escritores masivos corresponden a AUDIT-2B.2. No se ejecutaron operaciones contra NeonDB ni despliegues, commits o pushes.
