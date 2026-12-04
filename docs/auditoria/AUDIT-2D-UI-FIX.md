# AUDIT-2D-UI-FIX — Filtros, contexto y paginación de Auditoría

## 1. Estado inicial

Rama dev. Se revisaron AGENTS.md, el árbol de trabajo y AUDIT-2D. Se preservaron los cambios de las fases anteriores, incluidos los borrados locales de informes y la regla local de .gitignore que deja visible docs.

## 2. Archivos

Backend en AuditQueryController, AuditQueryService, AuditLookupDto y las pruebas HTTP. Frontend en AuditConsole, AuditLookup, AuditContextDialog, los contratos audit-log, el cliente Axios y sus pruebas.

## 3. Calendarios

Desde y Hasta reutilizan DateField. Muestran el formato DD/MM/YYYY y permiten limpiar desde el calendario. La fecha final se convierte al comienzo local del día siguiente y se envía como límite UTC exclusivo. Se bloquean rangos invertidos y entradas inválidas antes de consultar.

## 4. Selectores

Usuario, Materia, Facultad, Carrera y Semestre comparten AuditLookup. Los seleccionados se conservan al aplicar filtros y solo sus IDs se envían al listado. La sección principal conserva los filtros existentes de módulo, acción, entidad, resultado y periodo. Los campos de IDs técnicos se retiraron.

## 5. Búsqueda

GET /api/audit-logs/options acepta kind y term. Busca coincidencias literales sin distinción de mayúsculas, limita a 20 resultados y acota la entrada a 80 caracteres. Usuario se distingue con el ID interno, ya que el nombre de inicio de sesión puede corresponder al C.I. o R.U. Materia incluye código académico. Facultad y Carrera permanecen independientes para conservar selecciones históricas.

## 6. Contratos

El selector devuelve id, label y hint. GET /api/audit-logs/:eventId/context devuelve current y previous con información académica proyectada. Se conservan los contratos anteriores y los filtros seguros del listado.

## 7. Diálogo

Ver contexto abre un diálogo MUI con información académica y usuario asociado. Presenta carga, ausencia de contexto, relación histórica no disponible y errores. Al cerrar o cambiar de evento se cancela la solicitud anterior.

## 8. Relaciones

La matrícula resuelve usuario, ID y rol. Un userId registrado en la proyección tiene precedencia frente al vínculo actual. Si la matrícula vigente contradice la materia, semestre o usuario registrados, se señala que el vínculo histórico no está disponible. Las consultas seleccionan únicamente columnas necesarias.

## 9. Historia

Los nombres proceden de los registros actuales. Los IDs, grupos y roles almacenados en el evento se conservan. Traslados muestran antes y después cuando la proyección contiene ambos ámbitos. Un registro eliminado se presenta como no disponible. No se deduce facultad o carrera a partir de relaciones actuales.

## 10. Seguridad

Ambas rutas auxiliares requieren audit-log.read y la asignación activa de SUPERADMIN. Contexto parte de una búsqueda de evento autorizada y no permite resolver una matrícula por su ID directamente. Los DTO no incluyen C.I., R.U., nombres de usuario de inicio de sesión, correos, credenciales ni relaciones completas.

## 11. Rendimiento y paginación

La tabla carece de consultas de nombres por fila. Al abrir el diálogo se resuelve un conjunto acotado. Los buscadores consultan al abrirse con debounce de 300 ms y cancelación. Al pie se mantiene el patrón MUI de cantidad visible, tamaño y navegación. El historial de cursores permite retroceder. Cambiar filtros o tamaño vuelve al principio, y cambiar tamaño conserva los filtros aplicados. No se calcula ni se muestra un total o un número global de página.

## 12. Pruebas frontend

Pruebas de DateField reutilizado, intervalo local inclusivo, filtro de usuario, cursores, retroceso, cambios de tamaño, limpieza y presentación del contexto. La suite completa aprobó 1051 pruebas en 129 archivos. La corrida focalizada aprobó 45 pruebas.

## 13. Pruebas backend

La integración prueba proyección del contexto, traslado con grupo cero, entidad desaparecida, validación de tipo y límite de opciones, y ausencia de datos sensibles.

## 14. HTTP con PostgreSQL desechable

Se usan JWT firmado y sesión persistida sobre el clúster local. Se verifican consulta válida, rechazo anónimo, Director y SUPERADMIN sin asignación activa, evento inexistente y cadena literal de búsqueda.

## 15. Regresiones

La suite backend completa aprobó 1468 pruebas y omitió 49. El comando devolvió error porque Activities recibió EPERM al limpiar su clúster temporal de Windows. La repetición de Activities y la integración HTTP de Auditoría aprobó las nueve pruebas, incluida la denegación posterior a revocar SUPERADMIN. TypeScript, ESLint, Prettier, los builds de Next.js, backend y worker, y git diff --check pasaron.

## 16. Limitaciones

La disposición adaptable usa los breakpoints del tema y conserva el desplazamiento horizontal de la tabla. La comprobación visual interactiva en las tres resoluciones y ambos modos queda pendiente. El sistema de consulta continúa limitado a SUPERADMIN activo.

## 17. Veredicto

**IMPLEMENTADO CON OBSERVACIONES.** Los flujos focalizados pasaron. Queda pendiente la comprobación visual interactiva. No se modificaron eventos de AuditLog ni NeonDB real y no se realizaron despliegues, commits o pushes.

## 18. Nombre del responsable

La columna Responsable usa el nombre y apellido actuales del usuario asociado a actorId y muestra su ID en una segunda línea. El detalle reutiliza la misma identidad. En los trabajos asíncronos se muestra al iniciador humano. Un actor SERVICE tiene una etiqueta descriptiva y una cuenta que ya no puede resolverse aparece como «Usuario no disponible».

El listado resuelve los IDs únicos de la página autorizada en una consulta agrupada a User. El DTO responsibleUser solo expone id y name, o null si no puede resolverse. El usuario afectado sigue consultándose por separado en Contexto académico. No se agregó información a los eventos históricos.

La regresión focalizada aprobó 7 pruebas HTTP con PostgreSQL local y 9 pruebas frontend. Se comprobó la identidad de actor en 500 eventos, la atribución al iniciador en trabajos asíncronos y los casos de actor técnico y usuario no disponible.
