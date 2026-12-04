# AUDIT-2D — Consulta administrativa del registro de auditoría

## 1. Resumen ejecutivo

El backend expone un listado acotado y un detalle de solo lectura. Materio incorpora la pantalla Registro de auditoría. La política inicial verifica SUPERADMIN contra la asignación activa y mantiene cerrados los ámbitos históricos que los eventos actuales no permiten demostrar.

## 2. Estado inicial

Rama dev en 5bf8eaa. El índice estaba limpio. El árbol contenía las fases anteriores y el cambio local de .gitignore. La configuración existente deja visible docs. Se revisaron AGENTS.md y los ocho informes previos.

## 3. Arquitectura

AuditQueryService proyecta el listado y el detalle. AuditQueryController aplica los decoradores de autorización existentes y AuditModule integra la lectura. Los escritores continúan usando AuditService.

## 4. Endpoints

GET /api/audit-logs y GET /api/audit-logs/:eventId. Las dos respuestas usan Cache-Control no-store y el formato ResponseInterceptor. La consulta carece de rutas de modificación o eliminación y de selectores que enumeren usuarios.

## 5. DTO y contratos

AuditQueryDto valida los catálogos, IDs, rangos, límite y forma del cursor. La respuesta de listado contiene data y meta con hasNextPage y nextCursor. El detalle proyecta valores seguros y metadatos seleccionados.

## 6. Permisos

audit-log.read se incorpora al catálogo de permisos de seed y a los decoradores. No se sembraron asignaciones ni permisos en bases existentes. El bypass actual de SUPERADMIN continúa operando.

## 7. Ámbitos académicos

Los filtros de facultad, carrera, materia, semestre y matrícula reducen la consulta permitida. Las relaciones actuales de Course, Career y Faculty no prueban la autoridad histórica sobre todas las evidencias. El backend valida la política en cada consulta.

## 8. SUPERADMIN

El JWT debe contener el rol y PostgreSQL debe confirmar que la cuenta activa conserva la relación con un rol SUPERADMIN activo. La misma condición se agrega a toda consulta de eventos. Las cuentas con un JWT antiguo que ya no conservan el rol quedan denegadas.

## 9. Director

Career.director permite identificar la dirección vigente. Los eventos académicos a menudo tienen courseId sin carrera histórica verificable. Director queda deshabilitado hasta aprobar y proveer una política para cambios de ámbito y traslados.

## 10. Decano

Faculty.dean acredita el vínculo vigente. La facultad histórica falta en parte de los eventos y no se infiere a partir de relaciones actuales. Decano queda deshabilitado con la misma política conservadora.

## 11. Roles excluidos

ADMIN, TEACHER, ASSISTANT y STUDENT quedan denegados. El permiso aislado no concede alcance global. Las rutas especializadas de dominio mantienen su autorización existente.

## 12. Paginación

Cursor HMAC de uso contextual, ligado al actor, rango, filtros y límite. Se utiliza el instante PostgreSQL con microsegundos y eventId para ordenar en sentido descendente. La página siguiente toma la tupla menor y solicita una fila adicional. No se computa un total global.

## 13. Filtros

La API permite módulo, acción, entidad, ID de entidad, resultado, actor, facultad, carrera, materia, semestre, matrícula, operación y correlación. El rango usa instantes UTC desde inclusivo y hasta exclusivo. La ventana por defecto es de 30 días, con máximo de 93 y hasta 100 filas por solicitud. Los valores de calendario se convierten desde la zona local en la interfaz.

## 14. SQL e índices

TypeORM parametriza los valores y solo utiliza nombres de campos del catálogo permitido. El listado selecciona columnas escalares. Se conservan los índices de fecha, entidad y actor. No se introdujo una migración de índices.

## 15. Pantalla

Ruta /dashboard/super-admin/audit con Card y tabla MUI. Los filtros se aplican al enviar el formulario. Axios usa el cliente compartido. La tabla reutiliza useDataTable y mantiene el orden impuesto por el servidor.

## 16. Menú lateral

Auditoría aparece en Superadministración para SUPERADMIN. El menú y la pantalla comparten el criterio de presentación. El backend es la autoridad definitiva.

## 17. Diálogo

El detalle presenta fecha local, actor, contexto, resultado, referencias y la comparación. La referencia a AttendanceAuditEvent es descriptiva y no inicia una lectura secundaria.

## 18. Diferencias

AuditDiff distingue cero, nulo, ausente, false y cadena vacía. Las creaciones y eliminaciones muestran ausencia de estado. Los criterios se presentan por ID y los cambios de conjuntos de roles y permisos incluyen IDs agregados y retirados cuando existen.

## 19. Privacidad e inventario

La lectura reutiliza las reglas de proyección de la versión 1 y excluye huellas. Cuando cambia una huella, solo se identifica el campo. El listado excluye before, after y metadata. Una versión desconocida conserva datos generales.

| Módulo | Entidades y contenido típico |
| --- | --- |
| GRADES | GRADE, nota y claves académicas |
| ATTENDANCE | ATTENDANCE, ATTENDANCE_SESSION, estado, modo y ventana. REFERENCE conserva ID de la evidencia combinada |
| GRADE_SCHEMES | GRADE_SCHEME, GRADE_ITEM, COURSE_GRADE_SCHEME, criterios, pesos y estado |
| ACTIVITIES | ACTIVITY, criterio y datos académicos |
| AUTHORIZATION | ROLE, PERMISSION, USER_ROLE, ROLE_PERMISSION, catálogo y conjuntos de IDs |
| USERS | USER, USER_SESSION, PASSWORD_RECOVERY, BULK_IMPORT, cambios permitidos, revocaciones y conteos |
| ENROLLMENTS | ENROLLMENT, identidad y contexto anterior y posterior |

Las acciones reales son CREATE, UPDATE, DELETE, REFERENCE y RESULT. El resultado puede ser CONFIRMED, REJECTED, FAILED o PARTIAL. Actor, ejecutor, operación, correlación y ámbito dependen del tipo de evento.

## 20. Pruebas unitarias

Se reutilizan las pruebas del contrato del núcleo y se prueban navegación, cliente API, interfaz y diferenciación de valores.

## 21. PostgreSQL

La integración utiliza un clúster local desechable y crea evidencias sintéticas mediante AuditService. Se comprueba la proyección y la paginación de 500 eventos con timestamps iguales.

## 22. HTTP

La integración utiliza JWT firmado, sesión persistida, JWT guard y PermissionsGuard reales. Comprueba el bypass de SUPERADMIN activo, la denegación de roles históricos no habilitados y de una asignación global obsoleta, formatos, detalle y rutas de solo lectura.

## 23. Frontend

Se prueban filtros, historial de cursores, limpieza, opciones de navegación, proyecciones de diferencias y escapado de texto. La suite frontend aprobó 1048 pruebas en 128 archivos. La ejecución restringida inicial no pudo renombrar los temporales de Vitest. Se repitió con un directorio temporal local.

## 24. Navegador

No se ejecutó un login interactivo en navegador. La integración HTTP utiliza usuarios y tokens sintéticos. La pantalla implementa un diseño adaptable y desplazamiento horizontal local.

## 25. Rendimiento

La integración cronometra diez peticiones de 50 filas y ejecuta EXPLAIN en PostgreSQL aislado. El recorrido de diez peticiones de 50 filas tomó 445 ms. EXPLAIN eligió IDX_audit_log_time después de actualizar las estadísticas del conjunto sintético. Los tiempos describen ese entorno y no representan producción.

## 26. Regresiones

La ejecución backend focalizada en serie aprobó 127 pruebas en diez suites y omitió ocho. Incluyó auditoría académica, administrativa, importaciones, módulos de lectura, worker y REM-3. La suite completa iniciada antes de reanudar quedó interrumpida sin un resultado concluyente. Pasaron TypeScript, ESLint, Prettier y los builds del backend y worker. El build de Next.js pasó después de resolver una restricción de Windows sobre el directorio generado .next.

## 27. Limitaciones

Director y Decano quedan deshabilitados por ámbito histórico insuficiente. El cursor conserva un recorrido ordenado, no una foto transaccional entre peticiones. Eventos nuevos anteriores al cursor pueden incorporarse al recorrido y los posteriores aparecen al reiniciar la consulta. Si la consulta usa el intervalo por defecto y cambia el día UTC, se deben volver a aplicar los filtros para reiniciar el cursor.

## 28. Decisiones institucionales pendientes

Aprobar visibilidad histórica por rol, tratamiento de traslados, retención y acceso a evidencias de seguridad o al historial combinado.

## 29. Riesgos para AUDIT-3

Confirmar flujos completos en navegador y usabilidad en móvil, tablet y tema oscuro. Medir consultas con volúmenes representativos antes de ampliar índices o alcance.

## 30. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** API y pantalla verificadas mediante PostgreSQL local, HTTP y pruebas frontend. Quedan para AUDIT-3 la matriz de navegador, el acceso histórico delegado y la corrida backend completa. No se modificó NeonDB real ni se realizaron despliegues, commits o pushes.
