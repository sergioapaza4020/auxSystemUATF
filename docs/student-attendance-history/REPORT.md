# Historial del estudiante y registro manual combinado

Fecha: 09/12/2026. Rama: `dev`.

## Auditoría

Se leyó AGENTS.md íntegramente y se buscaron instrucciones adicionales aplicables; solo existe el archivo raíz. Al iniciar había un cambio ajeno en README.md raíz, que se preservó. Se inspeccionaron sesiones, marcas, autorizaciones temporales, auditoría, matrícula, usuario, materia, semestre, JWT/permisos, endpoints, navegación estudiantil, tablas y formularios existentes.

La consulta propia `GET /api/attendances/student/my/:idEnrollment` devuelve un resumen académico, no un historial. La ruta terminada en `/sessions` lista oportunidades de registro; no se reutiliza como historial. El componente AttendanceHistory del auxiliar representa una planilla con conteos de otros estudiantes y acciones administrativas, por lo que no es adecuado para proyectarlo al estudiante.

El registro manual en GEOLOCATION_QR ya estaba implementado de forma completa en `saveCombinedAttendances` y `AttendanceManualContingencyDialog`. Se conserva esa implementación. No se creó un segundo endpoint, planilla, tipo de sesión o mecanismo de auditoría. Se hizo explícito el acceso mediante las etiquetas «Registrar manualmente» y «Corregir registro manual».

## Endpoints y autorización

Nuevo endpoint de lectura:

`GET /api/attendances/student/my/:idEnrollment/history`

Permiso reutilizado: `enrollment.get-my-enrollment`. La identidad procede de `@CurrentUser` y del JWT existente. El servicio exige que la matrícula sea STUDENT y pertenezca al usuario autenticado; la propiedad no se omite para SUPERADMIN. Una matrícula ajena o inexistente responde 403 sin revelar su contenido. La consulta queda restringida a curso y semestre de esa matrícula.

Se admiten matrículas propias inactivas para consultar historial; eso no habilita registro ni modificaciones. El acceso efectivo desde navegación depende de la disponibilidad de la matrícula en las pantallas existentes de materias. No se implementó un catálogo global adicional de gestiones anteriores.

Se incluyen sesiones de todos los auxiliares responsables del mismo contexto académico, sin escoger uno arbitrariamente. La lectura usa transacción REPEATABLE READ para datos y total paginado. No hay consultas de otros estudiantes ni escritura de marcas desde ese método.

Parámetros: page (1), limit (10, máximo 100), from/to (fechas calendario válidas YYYY-MM-DD), status, mode y method. Se valida también que el rango no esté invertido. Los valores se parametrizan; estados y modalidades se validan mediante enums existentes. El orden es fecha descendente, inicio descendente e ID descendente como desempate estable, respetando varias sesiones del mismo día.

Respuesta: envelope habitual `{ status, data: [...], meta: { page, limit, total, totalPages } }`. Cada fila contiene exclusivamente fecha, horario, modalidad de sesión, estado derivado de sesión, estado propio, método, timestamp propio, tema y flags de existencia/computabilidad. El ID de sesión se utiliza para identidad estable de filas; no se muestran actores ni IDs de otros usuarios.

No se devuelven observaciones administrativas, motivos reservados, coordenadas, radio, precisión, distancia, tokens, claves, autorizaciones ni eventos de auditoría.

## Estados y política académica

Se reutiliza `attendanceSessionComputableSql` junto con el helper TypeScript equivalente. No se cambian fórmulas, numeradores, denominadores ni ponderaciones.

El historial incluye marcas propias existentes y sesiones computables sin marca. OPEN sin marca continúa perteneciendo al flujo de registro; no aparece como ausencia histórica. OPEN con marca puede mostrarse, pero `isComputable` permanece false. Se excluyen borradores/canceladas sin marca y sesiones de autorregistro que todavía no computan. MANUAL mantiene su política histórica de computabilidad.

- Marca PRESENT: «Presente».
- Marca EXCUSED: «Permiso».
- Marca ABSENT: «Ausente explícito», `hasRecord: true`.
- Sin marca en sesión computable: «Sin registro · ausencia implícita», `status: null`, `hasRecord: false`, `isImplicitAbsence: true`.

El filtro ABSENT incluye los dos últimos casos, manteniendo su distinción. No se inserta ABSENT ni PENDING. Se comprobó la consulta antes/después contra el contenido de attendances.

La creación manual ordinaria histórica puede representar ABSENT mediante eliminación de la marca; importaciones y contingencias combinadas sí pueden persistirlo. El historial interpreta la existencia real de la fila y no convierte una ausencia implícita en marca guardada.

## Interfaz y navegación

Acceso: Mis materias → seleccionar materia → Mis asistencias. Se integra como sección de la pantalla existente `/dashboard/enrollments/:idEnrollment`, con ancla `#enrollment-attendance-history`. No hay otra pantalla global duplicada.

El enlace y la consulta se muestran solo para matrícula STUDENT propia con permiso de lectura. Se reutilizan AuthContext/useAuth, SectionNavigation, Axios, useDataTable en modo remoto, PaginationTable, MUI y estilos existentes. Los controles son exclusivamente de consulta.

Hay filtros de fecha, estado, modalidad y método de registro, restablecimiento, actualización/reintento y diálogo de detalle. La materia procede del contexto autorizado de la pantalla. Las fechas académicas se presentan como calendario sin conversión de día; los timestamps usan America/La_Paz.

La presentación contempla tabla en escritorio y tarjetas en móvil, texto en indicadores de estado, errores genéricos sin detalles internos, carga y vacío con el mensaje solicitado. El detalle usa datos ya autorizados de la fila; no hace consultas adicionales para revelar información. Se limpia al cambiar filtros/paginación. Las peticiones obsoletas se cancelan o ignoran y las filas de consultas anteriores se ocultan. El historial se refresca tras el registro del estudiante mediante la revisión compartida existente.

## Registro manual en sesión combinada

Se reutilizan:

- `POST /api/attendances/sessions/:idSession` y permiso `attendance.save`.
- `AttendanceManualContingencyDialog` con estado, motivo obligatorio y confirmación.
- Servicio `saveCombinedAttendances`, validación de matrícula y contexto académico, ownership y auditoría existentes.
- Bloqueo transaccional de sesión compartido con cierre y check-in combinado, y UNIQUE de sesión + matrícula.

El auxiliar no presenta QR ni GPS para esta operación. La sesión permanece GEOLOCATION_QR y la marca se guarda como MANUAL, con actor/timestamp del servidor. Siguen siendo obligatorios el motivo útil, permiso y contexto académico válido. Se conservan OPEN/CLOSED y correcciones posteriores al cierre únicamente según la política existente. DRAFT/SCHEDULED/CANCELLED no habilitan contingencias.

No se sobrescribe evidencia GEO/QR/COMB. Una corrección MANUAL exige el evento CREATE auditado y un nuevo motivo. No se habilitan markAll ni borrado físico para COMB. El estudiante sigue usando QR → desafío temporal → ubicación → confirmación, y no recibe controles administrativos.

En el historial del estudiante, una contingencia se muestra con modalidad «QR + geolocalización» y método «Manual». Nunca se presenta como prueba de validación QR/GPS.

## Archivos

Backend nuevos:

- `apps/backend-nest/src/dtos/attendances/student-attendance-history.dto.ts`
- `apps/backend-nest/src/services/attendances/student-attendance-history-postgres.spec.ts`

Backend modificados:

- `apps/backend-nest/src/services/attendances/attendances.service.ts`
- `apps/backend-nest/src/controllers/attendances/attendances.controller.ts`
- `apps/backend-nest/README.md`

Frontend nuevos:

- `src/interfaces/attendances/student-attendance-history.interface.ts`
- `src/hooks/attendances/useStudentAttendanceHistory.ts` y su `.test.ts`
- `src/views/attendance/StudentAttendanceHistory.tsx` y su `.test.tsx`
- `test/attendance-history-browser/{index.html,vite.config.mts,main.tsx,fixtures.ts}`

Frontend modificados, bajo `apps/materio-dashboard`:

- `src/api/attendances.service.ts` y su `.test.ts`
- `src/views/admin/enrollments/grades-card/StudentEnrollmentView.tsx`
- `src/views/admin/enrollments/grades-card/StudentGradesView.test.tsx`
- `src/views/attendance/AttendanceStudentRow.tsx`
- `src/views/attendance/AttendanceSheet.test.tsx`
- `src/views/attendance/StudentAttendanceAcademicRefresh.test.tsx`
- `README.md`

Las pruebas existentes de planilla se actualizan por las nuevas etiquetas explícitas de registro manual. Las pruebas de navegación conservan las cuatro secciones anteriores y comprueban la nueva quinta sección. Las pruebas aisladas de calificaciones reciben un contexto STUDENT coherente porque la nueva sección usa autenticación; no se alteró ninguna expectativa numérica ni se eliminaron comprobaciones de calificaciones.

## Pruebas y calidad

- Backend: 10 suites, **227 pruebas aprobadas**, incluyendo historial propio, permisos, contrato de guardado, ciclo de vida, check-in, tokens, consulta individual y COMB con JWT real sobre PostgreSQL aislado. La suite combinada existente comprueba carreras entre autorregistro/manual/cierre, duplicados, rollback de auditoría y evidencia protegida.
- Se añadió después el caso específico de múltiples auxiliares/otro semestre y se repitió la suite nueva: **6/6 aprobados**. Esos seis incluyen cinco casos ya presentes en el conjunto anterior; no se suman como seis casos adicionales distintos.
- Frontend completo: **142 archivos y 1.165 pruebas aprobadas**. Incluye historia, hooks, permisos, navegación, planilla, contingencias y regresión de matrícula/calificaciones.
- Comprobación focalizada final tras ajustar cierre del detalle: **25/25 aprobados**.
- TypeScript frontend y backend, lint de ambas aplicaciones, formato de archivos afectados y build backend: aprobados. Build frontend final: aprobado. El primer intento compiló y validó tipos, pero falló al reunir el artefacto generado de `/error`; el build normal se repitió y terminó correctamente, sin cambiar esa ruta.
- `git diff --check`: aprobado.

Una primera prueba nueva asumía que el guardado MANUAL ordinario persistía ABSENT. Se corrigió su fixture al comprobar que esa política conserva ausencia implícita, sin cambiar el dominio para forzar el resultado. Una prueba adicional se corrigió por estar inicialmente anidada dentro de otra. Ambos errores del montaje de pruebas se resolvieron y se repitieron los casos.

## Límites y revisión visual

La comprobación visual real en escritorio/tableta/teléfono sigue pendiente. El navegador conectado no pudo alcanzar el servidor localhost y su página de error impidió continuar la inspección. No se declara aprobada esa comprobación ni se eludió la política del navegador.

Queda una fixture visual aislada con el componente real y API sintética, sin producción. Permite revisar vista normal, modo oscuro (`dark=1`), vacío (`scenario=empty`) y error (`scenario=error`). La fixture no sustituye los tests PostgreSQL ni acredita validación visual realizada. Se detuvo el servidor de prueba al finalizar el intento.

No se modificó el resumen académico legado que puede rechazar contextos con varios auxiliares: el nuevo historial no comparte esa selección y sí contempla todos los responsables. Corregir aquel resumen supondría otra tarea académica.

No se modifica el archivo del manual externo; la navegación y consulta son coherentes con 4.5.6, Consultar el estado de asistencia.

## Veredicto

Historial e integración del acceso manual implementados y verificados automáticamente. Se reutiliza la contingencia combinada existente, manteniendo seguridad y trazabilidad. Pendiente la revisión visual real y cualquier validación de despliegue autorizada.

No se modificaron entidades, no se crearon migraciones, no se tocaron Redis o BullMQ, no se instalaron dependencias, no se alteraron datos de producción/Neon y no hubo commits, push ni despliegue. La preparación de bases y registros sintéticos ocurrió exclusivamente en clústeres PostgreSQL temporales propiedad del helper de tests.
