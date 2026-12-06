# TOUR-4 · Generación de informes

La séptima guía explica cómo revisar la materia, completar un borrador y usar las descargas de informes. Reutiliza el registro, la carga diferida de Driver.js 1.14.0, el popover Materio, el botón **Ayuda**, la invitación de primera visita y la gestión de foco de TOUR-1 a TOUR-3.

## Pantalla y disponibilidad

La ruta `/dashboard/enrollments/[idEnrollment]/reports` renderiza `ReportPage` después de verificar `enrollment.get-students-by-enrollment`. La API vigente comprueba que el usuario sea auxiliar activo de la matrícula solicitada. La guía espera la sesión inicializada, una respuesta válida del informe y la coincidencia de la matrícula y `contextKey` con la lista de contextos que ya usa el selector. No añade consultas. **Ayuda** está debajo de «Preparación del informe semestral», en el mismo contenedor que el formulario. **Guardar** y el título dinámico siguen en la navegación fija.

El identificador `assistant-reports`, versión 1, guarda la invitación y finalización en `sigad:tour:<idUsuario>:assistant-reports:v1`. El código de la materia y el contenido del borrador quedan fuera de las preferencias. La invitación es común a las materias del mismo usuario. **Ayuda** permite iniciar desde el primer paso después de omitir o finalizar. Cambiar la ruta, matrícula o sesión cierra la instancia sin registrar finalización.

| Paso                              | Objetivo `data-tour`                                               | Componente y condición                                                                                      |
| --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Generación de informes            | `assistant-reports-heading`                                        | Encabezado real del editor.                                                                                 |
| Información de tu materia         | `assistant-reports-context`                                        | Selector de materia, grupo y semestre.                                                                      |
| Secciones del informe             | `assistant-reports-sections`                                       | Navegación fija de `SectionNavigation`, con enlaces o menú compacto.                                        |
| Completar información             | `assistant-reports-fields`                                         | Campo Docente en Datos generales, como ejemplo de los campos de presentación.                               |
| Clases y actividades              | `assistant-reports-classes`                                        | Resumen de sesiones registradas, incluido el recuento cero. Se omite cuando la API no autoriza la consulta. |
| Información requerida             | `assistant-reports-required` o `assistant-reports-document-status` | Aviso existente del DSA o chip de disponibilidad del rotulado.                                              |
| Guardar tu avance                 | `assistant-reports-save`                                           | Botón Guardar junto al título dinámico, incluso cuando no hay cambios que guardar.                          |
| Descargar documentos              | `assistant-reports-docx`                                           | Botón del Rotulado como ejemplo. El texto enumera también la carta, el DSA y el informe final.              |
| Descarga conjunta                 | `assistant-reports-zip`                                            | Botón Descargar todos los informes. Su disponibilidad mantiene las reglas del formulario.                   |
| Ya conoces Generación de informes | Mensaje centrado                                                   | Finaliza el tutorial.                                                                                       |

Las secciones permanecen montadas. Driver.js se desplaza a cada objetivo y `ReportEditor` restaura la posición al salir del recorrido en la misma pantalla. El tour no selecciona una materia, cambia de sección mediante sus controles ni abre menús. La guía conserva el tema, el contraste y el movimiento reducido del controlador compartido.

## Borradores, descargas y errores

La protección de TOUR-3 intercepta eventos dirigidos al editor durante el tour. Cubre Guardar, las acciones de edición y las descargas DOCX y ZIP. Al iniciar, `useReportDraft` pausa la escritura automática y cancela inmediatamente el temporizador pendiente. Al cerrar, vuelve a activar el autoguardado con los cambios que el usuario ya tenía y conserva la versión hasta la siguiente operación normal. La guía solo se ofrece cuando la pantalla está lista y ninguna escritura o descarga está en curso.

Se conservan el Skeleton, la vista de acceso denegado, los mensajes de error y **Reintentar**. El informe de [primera carga](../reportes/REPORT-FIX-INITIAL-LOAD.md) registra que el fallo original quedó sin reproducir en su entorno de prueba. TOUR-4 mantiene ese flujo y puede probar la recuperación inyectando un error HTTP en la API sintética. Los documentos incompletos siguen mostrando los requisitos y controles deshabilitados del editor.

## Archivos de esta fase

Rutas de código relativas a `apps/materio-dashboard/src`.

- `components/tours/tour-registry.ts`, `TourRun.tsx` y `report-tour.test.ts` registran y verifican la séptima guía y la aplicación de la protección compartida.
- `components/SectionNavigation.tsx` comparte la detección del contenedor de desplazamiento con el editor. Junto con `components/ResponsiveNavigation.tsx`, permite resaltar los enlaces o el menú compacto de informes.
- `hooks/reports/useReportDraft.ts` y `useReportDraft.test.ts` cubren la pausa y reanudación del autoguardado con cambios pendientes.
- `views/reports/ReportPage.tsx`, `ReportPresentationDocuments.tsx` y `ReportRequiredWarnings.tsx` conectan Ayuda y los objetivos reales.

## Verificación técnica

| Comprobación            | Resultado                          |
| ----------------------- | ---------------------------------- |
| Pruebas focalizadas     | 61 pruebas en 11 archivos.         |
| Suite frontend completa | 1.100 pruebas en 137 archivos.     |
| TypeScript              | `tsc --noEmit` correcto.           |
| ESLint y Prettier       | Comprobaciones correctas.          |
| Build de producción     | Next.js 14.2.35 generó 36 páginas. |
| `git diff --check`      | Correcto.                          |

La prueba del hook usa un reloj controlado y conserva el valor editado y la versión durante cinco segundos. Al reanudar, comprueba un único PATCH con el valor pendiente. El registro de guías comprueba la ruta, los objetivos opcionales, la independencia entre usuarios, las versiones y las preferencias de las guías anteriores.

## Registro de recorridos

| Fase   | Identificador                    | Contexto                                                        |
| ------ | -------------------------------- | --------------------------------------------------------------- |
| TOUR-1 | `home`                           | Inicio.                                                         |
| TOUR-1 | `student-course`                 | Detalle de la matrícula de estudiante.                          |
| TOUR-2 | `assistant-course`               | Detalle de la matrícula de auxiliar.                            |
| TOUR-2 | `assistant-course-configuration` | Diálogo de configuración abierto desde el detalle del auxiliar. |
| TOUR-3 | `assistant-grades`               | Calificaciones de la matrícula de auxiliar.                     |
| TOUR-3 | `assistant-attendance`           | Asistencia de la matrícula de auxiliar.                         |
| TOUR-4 | `assistant-reports`              | Editor de informes de la matrícula de auxiliar.                 |

## Verificación de seguridad en Edge

Se ejecutó la ruta real del build de producción con una API sintética en `127.0.0.1`. La prueba instrumentó las solicitudes HTTP, la activación de los enlaces de descarga y los eventos de descarga de Edge. Con un borrador parcialmente editado se intentó activar **Guardar**, **Descargar rotulado**, **Descargar todos los informes** y una acción de edición durante la guía. Se conservaron el valor del campo y la revisión 7, incluso después del intervalo normal de autoguardado.

| Operación                   | Durante la guía |                                    Después de cerrarla |
| --------------------------- | --------------: | -----------------------------------------------------: |
| PATCH de borrador           |               0 |              1 guardado manual, de la versión 7 a la 8 |
| Solicitudes de DOCX         |               0 |            1 descarga explícita de Rotulado, versión 8 |
| Solicitudes de ZIP          |               0 | 1 descarga explícita de los cuatro informes, versión 8 |
| Descargas iniciadas en Edge |               0 |                                  2 archivos sintéticos |

El menú compacto siguió permitiendo cambiar a Horarios y volver a Datos generales con el foco en la sección elegida. Elegir **Ahora no** conservó el acceso desde Ayuda y evitó repetir la invitación al cambiar de materia. También se verificaron la carga lenta y el Skeleton, un error HTTP 503 recuperado con **Reintentar**, un acceso sin permiso, el cierre por cambio de materia y un borrador vacío con descargas deshabilitadas. El escenario de permisos parciales omitió el paso de sesiones y ajustó el recorrido de diez a nueve pasos. **Tab**, **Shift+Tab**, **Enter** y **Escape** funcionaron en el diálogo y el foco volvió a Ayuda. Se inspeccionó el nombre accesible en el árbol de Edge. Queda pendiente una prueba con lector de pantalla.

Para reproducir la comprobación, inicia el frontend local con una API aislada y una cuenta de auxiliar. Prepara una materia con el borrador completo y otra sin borrador y con permisos parciales. Registra PATCH de borrador, GET de documentos y eventos de descarga. Edita Docente, inicia Ayuda antes del autoguardado e intenta Guardar y descargar durante la guía. Después de salir, guarda y descarga explícitamente en ese mismo entorno. La comparación debe usar la misma matrícula y versión de borrador en cada operación.

## Evidencias visuales y regresión

Edge 158.0.4370.45 recorrió los diez pasos en escritorio (1.366 × 900), los nueve pasos del borrador vacío en tablet (768 × 900, oscuro) y móvil (375 × 812, claro), y los diez pasos al 200 % de zoom nativo (viewport CSS de 320 × 400, oscuro). El paso de secciones resalta la fila de enlaces o el menú compacto real. Al 200 %, el menú y el popover quedan visibles sin superponerse. Se comprobó el retorno del desplazamiento inicial al cerrar la guía.

| Evidencia                                                                                                                                                                                                            | Escenario                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [Invitación](evidencias-tour-4/invitacion.png) y [bienvenida](evidencias-tour-4/escritorio-heading.png)                                                                                                              | Primera vista lista e inicio explícito.                     |
| [Contexto](evidencias-tour-4/escritorio-context.png), [secciones](evidencias-tour-4/escritorio-sections.png), [campos](evidencias-tour-4/escritorio-fields.png) y [clases](evidencias-tour-4/escritorio-classes.png) | Controles y datos reales del editor.                        |
| [Estado](evidencias-tour-4/escritorio-document-status.png) y [Guardar](evidencias-tour-4/escritorio-save.png)                                                                                                        | Disponibilidad del Rotulado y acción del encabezado fijo.   |
| [DOCX](evidencias-tour-4/escritorio-docx.png) y [ZIP](evidencias-tour-4/escritorio-zip.png)                                                                                                                          | Acciones habilitadas.                                       |
| [Tablet en oscuro](evidencias-tour-4/tablet-oscuro-sections.png) y [móvil con ZIP pendiente](evidencias-tour-4/movil-claro-zip.png)                                                                                  | Menú compacto y documentos incompletos.                     |
| [Menú al 200 %](evidencias-tour-4/zoom-200-sections.png) y [ZIP al 200 %](evidencias-tour-4/zoom-200-zip.png)                                                                                                        | Reflujo de los controles y del popover en oscuro.           |
| [Registro de Edge](evidencias-tour-4/verificacion-edge.json)                                                                                                                                                         | Objetivos, dimensiones, operaciones y descargas sintéticas. |

Las seis guías anteriores se iniciaron desde su contexto real y se avanzó hasta **Finalizar** con los objetivos disponibles de la cuenta sintética. Edge recorrió 7 pasos de Inicio, 3 de materia como estudiante, 6 de materia como auxiliar, 6 de configuración, 3 de calificaciones y 4 de asistencia. Los escenarios vacíos y de permisos parciales de las fases anteriores siguen cubiertos por sus pruebas y conservan sus propios selectores.

**Veredicto.** TOUR-4 está implementado en `dev` y verificado en Edge contra datos sintéticos. El recorrido conserva los cambios pendientes y las descargas normales funcionan después de cerrarlo. La sesión con lector de pantalla y la reproducción del incidente histórico de primera carga en una sesión real quedan pendientes.
