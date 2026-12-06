# TOUR-3 · Registro de calificaciones y asistencia

TOUR-3 incorpora dos guías explicativas para la matrícula de auxiliar. Reutiliza el registro, el botón **Ayuda**, la invitación de primera visita y el popover de TOUR-1 y TOUR-2. Driver.js 1.14.0 se carga al iniciar la guía. Cada guía nueva usa la versión 1 y una clave por usuario, recorrido y versión. Las claves anteriores conservan su uso.

## Calificaciones · `assistant-grades`

La ruta `/dashboard/enrollments/[idEnrollment]/grades` renderiza `GradeManagement`. La API de matriz exige `grade.get-by-enrollment` y resuelve la matrícula de auxiliar. La guía espera una respuesta válida para la matrícula de la ruta. La edición exige `grade.create` y `grade.update`.

| Paso                             | Objetivo `data-tour`                                                     | Disponibilidad                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Registro de calificaciones       | `assistant-grades-heading`                                               | Título Calificaciones, tras cargar la matriz.                                                                                       |
| Seleccionar criterio o actividad | `assistant-grades-activity`, con alternativa `assistant-grades-criteria` | Selector Actividad en la vista Por actividad o grupo de criterios disponible.                                                       |
| Lista de estudiantes             | `assistant-grades-table`                                                 | Contenedor de la planilla o estado vacío de estudiantes. Si falta el esquema o la actividad, la pantalla muestra su aviso habitual. |
| Registrar notas                  | `assistant-grades-input`                                                 | Campo editable existente en `GradePlanTable`. Se omite con filas vacías o edición bloqueada.                                        |
| Validación de calificaciones     | `assistant-grades-errors`, con alternativa `assistant-grades-scale`      | Aviso de valores inválidos ya presentes o indicador de escala de registro.                                                          |
| Guardar calificaciones           | `assistant-grades-save`                                                  | Botón de `GradeChangesBar` cuando ya existe un borrador y el usuario tiene acceso de edición.                                       |
| Ya conoces la planilla           | Mensaje centrado                                                         | Finaliza la explicación.                                                                                                            |

La pantalla mantiene la navegación Planilla/Por actividad, la validación de celdas y los mensajes de guardado existentes. Iniciar la guía conserva filtros, selección, valores editados y cambios pendientes.

## Asistencia · `assistant-attendance`

La ruta `/dashboard/enrollments/[idEnrollment]/attendance` conserva el flujo de matrícula y permisos. Ayuda exige una matrícula activa de auxiliar y `attendance.session.get-by-enrollment`. El historial y la lista que necesita la vista deben haber terminado de cargar. Cuando falla el historial se mantiene un aviso y la acción **Reintentar historial**. Los métodos mostrados corresponden a la sesión actual. El usuario abre una sesión o cambia a Historial mediante los controles existentes.

| Paso                                  | Objetivo `data-tour`                                                  | Disponibilidad                                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Control de asistencia                 | `assistant-attendance-heading`                                        | Título real de la pantalla.                                                                                          |
| Sesiones de asistencia                | `assistant-attendance-recent` o `assistant-attendance-navigation`     | Historial rápido o navegación Asistencia/Historial de sesiones, incluida su presentación compacta.                   |
| Nueva sesión                          | `assistant-attendance-create` o `assistant-attendance-history-create` | Control habilitado por los permisos de creación y apertura.                                                          |
| Registro manual                       | `assistant-attendance-manual`                                         | Grupo de marcas editable o acción de contingencia disponible. La guía omite controles bloqueados y filas protegidas. |
| Registro mediante QR                  | `assistant-attendance-qr`                                             | Mostrar QR en una sesión QR o combinada abierta con `attendance.qr.get`.                                             |
| Verificación de ubicación             | `assistant-attendance-geo`                                            | Control de configuración o consulta de ubicación en una sesión GEO o combinada accesible.                            |
| Revisar asistencias                   | `assistant-attendance-records` o `assistant-attendance-history`       | Resultados de la sesión, estado vacío correspondiente o historial visible.                                           |
| Guardar asistencia                    | `assistant-attendance-save`                                           | Planilla de una sesión editable para una cuenta con `attendance.save`.                                               |
| Ya conoces las opciones de asistencia | Mensaje centrado                                                      | Finaliza la explicación.                                                                                             |

La creación, el ciclo de apertura y cierre, la renovación del QR, la configuración geográfica y las importaciones mantienen sus diálogos y permisos originales. Para evitar sustituir una fila resaltada por un Skeleton, la actualización periódica de la planilla combinada se reanuda al cerrar la guía. La consulta del ciclo de vida de la sesión conserva su comportamiento.

## Protección y accesibilidad

Driver.js mantiene la interacción explicativa, la gestión del foco, el retorno a Ayuda, la navegación por teclado y el diseño Materio. Para ambas pantallas TOUR-3, una protección adicional en fase de captura intercepta clics, entradas de teclado, cambios de campos, envíos y arrastres dirigidos al contenedor académico. Su señal se cancela al cerrar la guía o al desmontar la pantalla. El popover, el scroll y las acciones normales después de cerrar conservan su funcionamiento. Los diálogos académicos se abren explícitamente fuera del recorrido.

Los objetivos existentes se filtran al empezar, y los controles repetidos se resuelven a un elemento real de la tabla. El desplazamiento permite alcanzar celdas fuera del viewport horizontal. Los objetivos ausentes se omiten del contador; un fallo de carga mantiene la vista de error y su recuperación.

## Archivos

| Ruta relativa a `apps/materio-dashboard/src`          | Cambios                                                                                                                                                                                      |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/tours`                                    | `tour-registry.ts`, `TourLauncher.tsx`, `TourRun.tsx`, `protect-tour-screen.ts` y `academic-tours.test.ts`.                                                                                  |
| `views/admin/enrollments/grade-management`            | `GradeManagement.tsx`, `GradeChangesBar.tsx`, `GradePlanTable.tsx` y `GradeManagement.test.tsx`.                                                                                             |
| `app/dashboard/enrollments/[idEnrollment]/attendance` | `page.tsx`.                                                                                                                                                                                  |
| `hooks/attendances`                                   | `useAttendances.ts`, para informar fallos al reintentar las listas de historial.                                                                                                             |
| `views/attendance`                                    | `AttendanceHistory.tsx`, `AttendancePageHeader.tsx`, `AttendanceSessionToolbar.tsx`, `AttendanceSheet.tsx`, `AttendanceSidebar.tsx`, `AttendanceStudentRow.tsx` y `AttendancePage.test.tsx`. |

## TOUR-4

Aplicar el mismo registro a informes. Identificar primero sus acciones reales y verificar con datos sintéticos que explicar una vista no dispara envíos, exportaciones ni cambios de configuración.

## Verificación en Edge

El build se ejecutó con una API académica sintética en loopback. Se comprobaron la invitación, reinicio desde Ayuda, avance, retroceso, cierre, persistencia independiente y retorno del foco. El escenario de notas incluyó borradores, celdas bloqueadas, materias con y sin estudiantes o actividades, error HTTP, reintento y cancelación al cambiar de matrícula. En asistencia se recorrieron una sesión manual, QR, GEO y una materia vacía con permisos parciales. Los diálogos que abre la selección normal de una sesión se cerraron antes de iniciar Ayuda.

Se intentaron activar los controles de escritura y las acciones contextuales durante las guías. Las notas y las marcas conservaron sus borradores. La API recibió **cero escrituras durante los recorridos**. Como control del banco de pruebas, después de cerrar las guías se confirmaron dos guardados explícitos, uno de calificaciones y otro de asistencia, sobre la API sintética. El registro aceptó únicamente `PATCH /api/grades/bulk/10` y `POST /api/attendances/sessions/21`, ambos iniciados fuera de la guía. La prueba verificó que el paso de QR no solicitó un código y que el paso de geolocalización no invocó la API de ubicación del navegador.

Se volvieron a ejecutar en Edge las cuatro guías anteriores. También se probaron ambos recorridos nuevos en claro y oscuro, escritorio, tablet, móvil y zoom nativo de 200 %. En la planilla de notas, la columna fija deja de cubrir temporalmente la celda durante su paso y vuelve a su posición habitual al salir.

| Evidencia                                                                                                                                | Escenario                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [Notas con borrador](evidencias-tour-3/01-notas-borrador-escritorio.png)                                                                 | Guardar calificaciones resaltado con un cambio previo.           |
| [Asistencia manual](evidencias-tour-3/02-asistencia-manual-escritorio.png)                                                               | Controles de marcas en una fila editable.                        |
| [Nueva sesión](evidencias-tour-3/02-nueva-sesion.png)                                                                                    | Botón real de creación.                                          |
| [QR](evidencias-tour-3/03-qr-escritorio.png) y [ubicación](evidencias-tour-3/03-ubicacion.png)                                           | Controles disponibles en sesiones con el método correspondiente. |
| [Notas en tablet](evidencias-tour-3/04-calificaciones-tablet.png) y [asistencia en tablet](evidencias-tour-3/05-asistencia-tablet.png)   | Viewport de 800 × 1.000.                                         |
| [Notas en móvil](evidencias-tour-3/04-calificaciones-movil.png) y [asistencia en móvil](evidencias-tour-3/05-asistencia-movil.png)       | Viewport de 390 × 844.                                           |
| [Notas al 200 %](evidencias-tour-3/04-calificaciones-zoom-200.png) y [asistencia al 200 %](evidencias-tour-3/05-asistencia-zoom-200.png) | Zoom nativo con viewport CSS de 320 × 400.                       |
| [Sin sesiones](evidencias-tour-3/06-asistencia-sin-sesiones.png)                                                                         | Historial vacío de una matrícula con permisos parciales.         |

La validación de accesibilidad cubrió Tab, Shift+Tab, Enter, Escape, diálogo de guía y retorno del foco. Queda pendiente una sesión con lector de pantalla.

## Regresión técnica y veredicto

| Comprobación            | Resultado                                   |
| ----------------------- | ------------------------------------------- |
| Pruebas focalizadas     | 235 pruebas en 15 archivos.                 |
| Suite frontend completa | 1.096 pruebas en 136 archivos.              |
| TypeScript              | `tsc --noEmit` correcto.                    |
| ESLint y Prettier       | Comprobaciones correctas.                   |
| Build de producción     | Next.js 14.2.35 compiló y generó las rutas. |
| `git diff --check`      | Correcto.                                   |

**Veredicto.** TOUR-3 implementado en `dev`. Las dos guías explican los controles reales de la matrícula de auxiliar y conservan la edición normal al cerrar. La validación de escrituras utilizó únicamente la API sintética local.
