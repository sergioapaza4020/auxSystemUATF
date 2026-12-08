# TOUR-2 · Materia y configuración del auxiliar

TOUR-1 aportó el registro, la carga diferida de Driver.js 1.14.0, los popovers Materio, Ayuda y la invitación. TOUR-2 agrega dos entradas al mismo registro y conserva las claves existentes. Cada recorrido nuevo usa la versión 1 y se recuerda por usuario y guía, con la misma preferencia para todas las materias que comparten el recorrido.

## Pantallas y objetivos

La ruta real de ambos contextos es `/dashboard/enrollments/[idEnrollment]`. La vista de detalle selecciona la guía según el rol de la matrícula devuelta por la API y la pantalla montada. La configuración se abre con **Configurar evaluación** o **Editar configuración**. El recorrido del detalle se desmonta cuando se abre la configuración o el diálogo de actividades.

### Materia como auxiliar · `assistant-course`

| Paso                      | Objetivo `data-tour` y componente                                                                         | Disponibilidad                                                                                                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tu materia                | `assistant-course-heading` en `EnrollmentHeader`                                                          | Encabezado renderizado para la matrícula de auxiliar.                                                                                                                            |
| Información general       | `assistant-course-information` en la fila de semestre y grupo                                             | Montado junto con el encabezado.                                                                                                                                                 |
| Estudiantes asignados     | `assistant-course-students` en el contenedor de la tabla o en el estado vacío de `EnrollmentStudentsCard` | Consulta satisfactoria de resumen con `grade.get-by-enrollment` o de lista con `enrollment.get-students-by-enrollment`. El mismo contenedor cubre tabla paginada y estado vacío. |
| Gestión de calificaciones | `assistant-course-grades` en **Gestionar calificaciones**                                                 | El acceso existente requiere `grade.get-by-enrollment`, `grade.create` y `grade.update`.                                                                                         |
| Control de asistencia     | `assistant-course-attendance` en **Tomar asistencia**                                                     | El objetivo exige `attendance.session.get-by-enrollment`. La pantalla de destino aplica sus permisos operativos.                                                                 |
| Configurar la materia     | `assistant-course-configure` en **Configurar evaluación** o **Editar configuración**                      | Estado del esquema resuelto y permisos para consultar el esquema, consultar el catálogo y crear o actualizar según corresponda.                                                  |
| Ya conoces tu materia     | Mensaje centrado                                                                                          | Disponible al terminar los pasos presentes.                                                                                                                                      |

### Configuración · `assistant-course-configuration`

El recorrido se activa en `AssistantGradeSchemeDialog` abierto manualmente. La disponibilidad requiere `assistant-grade-scheme.get-one`, `grade-item.get-all` y `assistant-grade-scheme.create` o `assistant-grade-scheme.update` según el estado del esquema. El catálogo debe terminar de cargar correctamente. Si hay un diálogo de confirmación o un guardado en curso, se oculta Ayuda.

| Paso                             | Objetivo `data-tour` y componente                                                 | Disponibilidad                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Configuración de la materia      | `assistant-configuration-heading` en el título                                    | Visible con el diálogo abierto.                                                                             |
| Esquema de calificaciones        | `assistant-configuration-scheme` en **Nombre**                                    | Disponible al crear y editar. La explicación incluye **Descripción**.                                       |
| Criterios de evaluación          | `assistant-configuration-criteria` en **Elementos del esquema**                   | Cabecera de `GradeSchemeItemsEditor` tras cargar el catálogo, incluso sin criterios seleccionados.          |
| Porcentajes y ponderaciones      | `assistant-configuration-weights` en **Porcentaje del auxiliar**                  | Disponible al crear y editar. La explicación distingue el aporte total de los porcentajes de cada criterio. |
| Guardar configuración            | `assistant-configuration-save` en **Guardar cambios** o **Guardar configuración** | Disponible como explicación incluso cuando el formulario mantiene el botón deshabilitado.                   |
| Guía de configuración completada | Mensaje centrado                                                                  | Confirma el fin del tutorial.                                                                               |

## Carga, pantallas compactas y accesibilidad

La matrícula conserva su Skeleton y sus límites de acceso. Los estados de carga de esquema y estudiantes autorizados marcan la vista como pendiente mediante el mecanismo de TOUR-1. Los pasos opcionales se calculan al iniciar para que el contador refleje los objetivos presentes. Los objetivos existen en escritorio y móvil. El recorrido desplaza el contenido al objetivo y aprovecha el contenedor scrollable del diálogo para los criterios y porcentajes. La tabla, las secciones y el menú compacto conservan su estado al avanzar. Estudiantes y sus accesos pueden quedar después del primer viewport; en el diálogo, Nombre, Elementos del esquema y Porcentaje del auxiliar pertenecen al área desplazable, mientras Guardar permanece en el pie.

El diálogo cede temporalmente el control de foco y Escape a Driver.js mientras corre la guía. Al cerrar la guía, el foco vuelve a Ayuda y MUI retoma su gestión habitual. El botón Ayuda del detalle vuelve a estar disponible cuando MUI retira la ocultación temporal del contenido durante el cierre del diálogo. Un cambio de matrícula o pantalla elimina la instancia y conserva únicamente la preferencia correspondiente. El overlay bloquea los controles académicos durante la explicación. Los valores del editor y las solicitudes existentes corresponden a la pantalla y a las acciones explícitas del usuario.

## Archivos

- Registro, lanzador y pruebas en `src/components/tours`.
- Integración del detalle en `src/views/admin/enrollments/EnrollmentDetail.tsx`, `EnrollmentHeader.tsx`, `EnrollmentStudentsCard.tsx` y `AssistantGradeSchemeCard.tsx`.
- Integración del formulario en `src/views/admin/enrollments/AssistantGradeSchemeDialog.tsx` y `src/views/admin/grade-schemes/components/GradeSchemeItemsEditor.tsx`.
- Pruebas de contexto y diálogo en `EnrollmentDetail.test.tsx` y `AssistantGradeSchemeDialog.test.tsx`, junto con la prueba de resaltado de `EnrollmentStudentsCard.test.tsx`.

## TOUR-3

Reutilizar Ayuda, el registro y el ciclo de vida en los recorridos de calificaciones, asistencia e informes. Identificar los objetivos de cada pantalla a partir de sus propias comprobaciones de acceso y probar los controles académicos con solicitudes sintéticas.

## Verificación en Edge

La prueba usó el build de producción y una API de matrículas sintéticas en loopback. Se recorrieron los pasos de materia y configuración con esquema existente, se repitió la guía en una materia sin esquema y se verificó el contador reducido con permisos parciales y lista vacía. También se comprobó la separación entre una cuenta de auxiliar y una cuenta con asignaciones mixtas, el retorno del foco, Escape dentro del diálogo, el cierre al cambiar de materia y la cancelación de una consulta de estudiantes en curso.

Se compararon los valores del formulario antes y después de la guía, se intentó pulsar el botón de guardado resaltado y se inspeccionaron las solicitudes. Los valores fueron idénticos y las guías no enviaron solicitudes académicas. Se volvieron a iniciar los recorridos de inicio y materia del estudiante de TOUR-1. Se verificó el nombre del popover en el árbol de accesibilidad de Edge.

| Evidencia                                                                     | Escenario                                                                     |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [Materia en escritorio](evidencias-tour-2/01-materia-escritorio.png)          | Acceso real a Editar configuración con el sidebar expandido.                  |
| [Guardar en escritorio](evidencias-tour-2/02-guardar-escritorio.png)          | Botón Guardar cambios resaltado en el diálogo real.                           |
| [Permisos parciales](evidencias-tour-2/03-lista-vacia-permisos-parciales.png) | Contenedor estable de Estudiantes con lista vacía y progreso de cuatro pasos. |
| [Tablet en oscuro](evidencias-tour-2/04-tablet-oscuro.png)                    | Materia con navegación lateral compacta, 800 × 1.000.                         |
| [Configuración en móvil](evidencias-tour-2/05-configuracion-movil.png)        | Diálogo y popover en 390 × 844.                                               |
| [Zoom al 200 %](evidencias-tour-2/06-configuracion-zoom-200.png)              | Zoom nativo de Edge, con viewport CSS de 320 × 400.                           |

La verificación de tecnologías de asistencia cubrió teclado y semántica del diálogo en Edge. Queda pendiente una sesión con lector de pantalla.

## Regresión y veredicto

| Comprobación            | Resultado                                                               |
| ----------------------- | ----------------------------------------------------------------------- |
| Tests focalizados       | 79 pruebas en 10 archivos.                                              |
| Suite frontend completa | 1.090 pruebas en 135 archivos.                                          |
| TypeScript              | `tsc --noEmit` correcto.                                                |
| ESLint y Prettier       | Comprobaciones completas correctas.                                     |
| Build de producción     | Next.js 14.2.35 generó las rutas utilizadas para la validación en Edge. |
| `git diff --check`      | Correcto.                                                               |

La suite completa se ejecutó con un trabajador de Vitest y un directorio temporal dentro del workspace para recuperar los timeouts de arranque observados con mayor concurrencia en Windows.

**Veredicto.** TOUR-2 queda implementado en `dev`. Los recorridos de materia y configuración usan los controles, permisos y estados de carga reales del frontend. La validación funcional y visual se realizó con una API sintética.
