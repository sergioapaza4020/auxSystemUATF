# TOUR-ADMIN · Roles, permisos e importaciones masivas

Dos recorridos explicativos amplían el registro central a nueve guías. Reutilizan Driver.js 1.14.0, la carga diferida, el botón Ayuda del Vertical Layout, los popovers compactos de Materio, la invitación inicial y el almacenamiento independiente por usuario, guía y versión.

## Contextos y objetivos

| Guía y ruta                                                          | Disponibilidad real                                                                                                                                             | Objetivos                                                                                                                                                                           |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin-roles-permissions` v1 · `/dashboard/super-admin/roles`        | Consulta con `role.get-all`, tras cargar los roles. El paso de administración requiere `role.create` o un rol activo visible y `role.update`.                   | `admin-roles-heading`, `admin-roles-table`, `admin-roles-search`, `admin-roles-manage`. El listado usa su contenedor estable, también con tabla vacía.                              |
| Misma guía · diálogo Registrar rol o Editar rol                      | El usuario abre el diálogo con la acción normal. El lanzador espera que se cargue el catálogo, cede el foco a Driver.js y deja que MUI lo recupere al terminar. | `admin-roles-heading`, `admin-roles-permissions` cuando existe selector autorizado mediante `permission.get-all`, y `admin-roles-save`.                                             |
| Misma guía · `/dashboard/super-admin/permissions`                    | Catálogo cargado con `permission.get-all`.                                                                                                                      | `admin-roles-heading`, `admin-permissions-catalog`, `admin-permissions-filter`. La explicación cubre la consulta de claves, su grupo y estado, y remite a Roles para la asignación. |
| `admin-bulk-import` v1 · `/dashboard/super-admin/users/import`       | La pantalla exige `user.create`.                                                                                                                                | El rol se selecciona en el formulario existente.                                                                                                                                    |
| Misma guía · `/dashboard/admin/careers/[careerId]/students/import`   | `career.update`, `career.get-all` y carrera activa.                                                                                                             | La carrera elegida en el flujo original.                                                                                                                                            |
| Misma guía · `/dashboard/enrollments/[idEnrollment]/students/import` | `enrollment.create`, `enrollment.get-my-enrollment` y contexto activo de auxiliar titular validado por la vista.                                                | La materia y el semestre elegidos en el flujo original.                                                                                                                             |

### Pasos de importación

| Objetivo                                                                       | Elemento real                                                                                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `admin-import-heading`, `admin-import-stages`                                  | Título y progreso de preparación, revisión y resultado.                                                                              |
| `admin-import-operation`, `admin-import-template`, `admin-import-instructions` | Selector de rol o encabezado del destino, descarga de plantilla e instrucciones de esa operación.                                    |
| `admin-import-file`, `admin-import-validate`                                   | Etiqueta de selección de archivo y botón Revisar archivo. El paso puede explicar un botón deshabilitado cuando aún falta el archivo. |
| `admin-import-review`, `admin-import-issues`                                   | Aviso de revisión válida u observaciones reales que requieren corrección.                                                            |
| `admin-import-confirm`                                                         | Control que abre la confirmación, disponible solo si la previsualización permite avanzar.                                            |
| `admin-import-result`                                                          | Encabezado del resultado existente. Antes de importar, el cierre explica dónde aparecerá.                                            |

Las tres pantallas comparten el identificador y muestran solo lo disponible en la etapa actual. Finalizar completa la explicación del contexto, sin equivaler a la confirmación de una importación. Ayuda puede reiniciarla al cambiar de etapa. Los formularios de notas y asistencia son flujos académicos separados de estas tres importaciones administrativas.

## Protección de operaciones

Durante la ejecución se reutiliza la protección de eventos en fase de captura sobre el contenido activo o sobre todo el diálogo de roles. Clics, entradas, cambios, envíos y arrastres dirigidos a controles académicos o administrativos quedan bloqueados mientras dura la guía. Al cerrarla, se retira la protección y se devuelve el foco a Ayuda. El formulario de roles conserva su edición pendiente.

Las vistas de importación esconden Ayuda durante solicitudes activas y mientras la confirmación está abierta. La pantalla de usuarios también espera a que el trabajo en segundo plano llegue a un estado terminal. El recorrido conserva el archivo, la previsualización y la operación existente. Los controles, permisos, validaciones y endpoints de backend mantienen su flujo habitual.

## Cambios

- `components/tours` incorpora las dos definiciones, amplía la protección y prueba los objetivos por contexto.
- `views/super-admin/roles`, `views/super-admin/permissions`, `hooks/roles/useRoles.ts`, `hooks/permissions/usePermissions.ts` y `components/table/components/TableActions.tsx` conectan la disponibilidad y los objetivos administrativos.
- `views/super-admin/users/import/UserImportPage.tsx`, `views/admin/careers/import/CareerStudentImportPage.tsx` y `views/admin/enrollments/import/EnrollmentImportPage.tsx` exponen los controles de la etapa activa.

## Verificación en Edge

Se usó una API sintética en loopback. En Roles se recorrieron el listado paginado, la tabla vacía con acceso parcial, el catálogo, el formulario con permisos y el caso de acceso denegado. Un intento de guardar durante el recorrido conservó el nombre editado y produjo cero escrituras. Después de cerrar la guía, el guardado manual envió un único PUT a la API sintética.

En Importaciones se recorrieron los tres destinos. Para usuarios se comprobó el inicio sin archivo, un archivo seleccionado, el error de solicitud y su reintento, una previsualización con observaciones, una previsualización válida y un resultado terminado. La instrumentación recibió **cero descargas de plantilla, previsualizaciones, confirmaciones o escrituras iniciadas por las guías**. Las tres solicitudes de revisión y la única confirmación del registro fueron acciones explícitas fuera del recorrido. Con permisos parciales, la guía de usuarios apareció y el contexto restringido de carreras quedó sin Ayuda.

Se volvió a recorrer hasta el final cada una de las siete guías académicas desde Ayuda. Se comprobó el retorno de foco, Tab, Shift+Tab, Enter, Escape, el cierre por navegación, el título y la descripción asociados al diálogo y el uso de movimiento reducido. Edge comprobó los popovers en escritorio, tablet, móvil y zoom nativo al 200 %, con modos claro y oscuro. Queda pendiente una prueba con lector de pantalla y en dispositivos físicos.

| Evidencia                                                                                                                                                                                                                                                             | Escenario                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [Listado](evidencias-tour-admin/roles-escritorio.png), [diálogo](evidencias-tour-admin/roles-permisos.png), [tabla vacía móvil](evidencias-tour-admin/roles-movil.png)                                                                                                | Contextos de Roles y permisos.                                  |
| [Catálogo](evidencias-tour-admin/catalogo-permisos.png)                                                                                                                                                                                                               | Consulta de claves y estados.                                   |
| [Plantilla](evidencias-tour-admin/importacion-escritorio.png), [observaciones](evidencias-tour-admin/importacion-observaciones.png), [confirmación](evidencias-tour-admin/importacion-confirmacion.png), [resultado](evidencias-tour-admin/importacion-resultado.png) | Etapas reales en el flujo sintético de usuarios.                |
| [Carrera en tablet](evidencias-tour-admin/importacion-carrera.png), [matrículas en móvil](evidencias-tour-admin/importacion-movil.png), [modo oscuro al 200 %](evidencias-tour-admin/importacion-zoom-200.png)                                                        | Contextos académicos de importación y tamaños del popover.      |
| [Registro de Roles](evidencias-tour-admin/roles-edge.json) y [registro de Importaciones](evidencias-tour-admin/importaciones-edge.json)                                                                                                                               | Pasos observados, operaciones sintéticas y regresión académica. |

## Comprobaciones técnicas y veredicto

| Comprobación                                                 | Resultado                                                                                                                                                                                                               |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pruebas focalizadas                                          | 57 aprobadas en 12 archivos.                                                                                                                                                                                            |
| Suite frontend completa                                      | 1.121 aprobadas y 2 fallidas en 139 archivos. Ambas fallas corresponden a Configuración de cuenta, fuera del alcance. Las expectativas afectadas son la etiqueta `profile-name` y el número de valores «No registrado». |
| TypeScript, ESLint, build de producción y `git diff --check` | Correctos.                                                                                                                                                                                                              |
| Prettier                                                     | Correcto en los archivos de esta fase. El chequeo global detecta formato pendiente en `PersonalInformation.tsx` y `AssistantGradeSchemeDialog.tsx`, que ya tenían cambios locales.                                      |

**Veredicto.** Ambos recorridos están implementados y verificados en Edge con datos sintéticos, con cero escrituras iniciadas por las guías. Los siete recorridos académicos también finalizaron desde Ayuda. La suite global conserva dos fallas de Configuración de cuenta y dos avisos de formato en archivos ajenos. Esta fase solo modifica el frontend.
