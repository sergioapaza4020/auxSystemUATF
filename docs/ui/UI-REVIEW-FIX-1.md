# UI-REVIEW-FIX-1

## Estado inicial y alcance

La revisión se realizó en la rama `dev`. El árbol de trabajo ya incluía cambios de auditoría, documentación y navegación. El alcance de esta entrega se limita al frontend de SIGAD UATF.

## Inventario y cobertura

| Pantalla o componente                                      | Estado inicial                                                                                  | Cambio                                                                           | Cobertura de regresión                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------- |
| Roles, Usuarios, Permisos y Sesiones de usuario            | Las columnas de activación ya usaban `StatusChip`                                               | Se conserva la apariencia de Roles para Activo e Inactivo                        | Chip compartido y suites de las tablas      |
| Facultades                                                 | Texto Activa/Inactiva                                                                           | La columna Estado usa `StatusChip` con el booleano original                      | Tabla de Facultades                         |
| Carreras y Materias                                        | Texto Activo/Inactivo en `ReferenceCatalogTable`                                                | Ambas tablas usan `StatusChip`                                                   | Tabla de Materias y catálogos               |
| Matrículas administrativas                                 | Texto Activo/Inactivo                                                                           | La columna Estado usa `StatusChip`                                               | Página administrativa de Matrículas         |
| Semestres, esquemas de ponderación e ítems de calificación | Ya usaban el Chip compartido                                                                    | Conservan el patrón de Roles                                                     | Suites del catálogo y del Chip              |
| Prácticas y actividades, calificaciones y asistencia       | Las vistas de actividades filtran registros activos o presentan estados académicos y operativos | Se conservan las vistas y sus estados propios                                    | Suites de detalle, actividades y asistencia |
| Diálogos de alta y edición                                 | Roles usaba `info` para Guardar/Editar                                                          | El botón de envío de Roles usa `primary` con su variante y formulario existentes | Alta y edición de Roles                     |
| Informe semestral                                          | El botón competía por ancho con los enlaces de sección desplazables                             | Encabezado sticky con Datos generales, Guardar, estado y navegación              | Secciones y borrador                        |
| Asistencia por matrícula                                   | `Tabs` desplazables                                                                             | Pestañas MUI cuando caben y menú compacto cuando falta espacio                   | Selección y persistencia de ediciones       |
| Detalle de matrícula del auxiliar y vista del estudiante   | Enlaces de sección con desplazamiento horizontal                                                | Menú compacto por ancho disponible                                               | Detalle y navegación por secciones          |
| Configuración de cuenta y ejemplos de tarjetas             | Enlaces de cuenta que envuelven y pestañas de ejemplo                                           | Conservan su presentación                                                        | Configuración de cuenta                     |

## Estados

`StatusChip` conserva el Chip, el punto de 6 px, la altura de 28 px, el espaciado, la tipografía y los colores de éxito y error de Roles. El punto usa el mismo color del texto y es decorativo para los lectores de pantalla. Los consumidores revisados reciben booleanos de activación. Un valor ausente o distinto de los booleanos muestra «Desconocido» con un color neutro. La enumeración de verificación de registro pertenece a otro flujo. Las etiquetas que identifican roles asignados conservan sus nombres.

## Scrollbars y temas

`globals.css` define colores de pista, control y hover basados en la paleta activa de Materio. Las barras nativas cubren la página, el menú móvil, las tablas, los diálogos, los menús, Autocomplete y paneles con overflow. Los navegadores que admiten los selectores WebKit reciben estilos de control y hover. Los demás pueden usar `scrollbar-color` con el ancho del navegador. En colores forzados, las barras nativas conservan los estilos del navegador. El menú lateral de escritorio usa Perfect Scrollbar y los mismos tokens globales. Sus reglas conservan el desplazamiento y muestran el control cuando existe contenido desplazable.

## Guardar en modales e informes

El diálogo de Roles mantiene el vínculo con el formulario, el estado deshabilitado, la carga y el envío. Se revisaron también los diálogos de usuarios, permisos, catálogos, semestres, esquemas, ítems, actividades, foto de perfil y asistencia, incluidas las acciones de fecha y configuración.

El informe mantiene un único botón Guardar junto a Datos generales. La barra usa el fondo sólido del tema y un borde. El layout de dashboard actual usa una cabecera estática y el desplazamiento ocurre en el documento, por lo que la barra se fija con `top: 0` al llegar al borde superior. El título y el botón pueden ocupar dos filas. La navegación mide la altura real de la barra al llevar el foco y el desplazamiento a una sección. El botón llama al mismo guardado unificado, con los mismos estados, validaciones y protección frente a solicitudes duplicadas. Las secciones siguen montadas y comparten el borrador existente.

## Navegación responsive

`ResponsiveNavigation` observa el ancho del contenedor y el ancho intrínseco de la navegación. Si falta espacio, el botón muestra la sección actual y un menú MUI ofrece todas las opciones con sus estados de selección y deshabilitado. La medición usa un bloque oculto en modo compacto que queda fuera del recorrido de teclado. El informe y las matrículas mantienen enlaces de sección y desplazamiento vertical. Asistencia mantiene el valor controlado, los paneles y las relaciones entre pestañas y paneles.

## Archivos de la entrega

Las rutas de frontend son relativas a `apps/materio-dashboard`.

- `src/app/globals.css`
- `src/app/dashboard/admin/enrollments/page.tsx`
- `src/app/dashboard/enrollments/[idEnrollment]/attendance/page.tsx`
- `src/components/ResponsiveNavigation.tsx` y `ResponsiveNavigation.test.tsx`
- `src/components/SectionNavigation.tsx` y `SectionNavigation.test.tsx`
- `src/components/table/components/StatusChip.tsx` y `StatusChip.test.tsx`
- `src/views/admin/catalogs/FacultiesTable.tsx`, `ReferenceCatalogTable.tsx` y `CoursesTable.test.tsx`
- `src/views/admin/enrollments/EnrollmentDetail.tsx`
- `src/views/admin/enrollments/grades-card/StudentEnrollmentView.tsx`
- `src/views/attendance/AttendancePage.test.tsx`
- `src/views/reports/ReportPage.tsx`
- `src/views/super-admin/roles/components/RoleEditDialog.tsx` y `RoleEditDialog.test.tsx`
- `docs/ui/UI-REVIEW-FIX-1.md` desde la raíz del repositorio. Esta ruta admite seguimiento por Git con las reglas actuales.

## Resultados visuales y funcionales

Se comprobó el frontend en Edge con respuestas HTTP simuladas. La prueba montó el informe, los componentes de tabla y el diálogo de Roles con el layout de Materio. Se inspeccionaron capturas del informe claro a 1440 × 900, del informe oscuro a 320 × 568 y de las tablas y el diálogo en oscuro.

| Verificación de navegador                                                                                    | Resultado                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Informe en claro y oscuro a 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024, 390 × 844, 375 × 812 y 320 × 568 | Guardar se mantuvo único y visible al pasar de la primera a la última sección. El encabezado de destino llegó por debajo de la barra. No apareció desplazamiento horizontal de página.                                                                                                                             |
| Espacio disponible y navegación                                                                              | Enlaces visibles en línea cuando cabían. El menú compacto mostró la selección y mantuvo disponibles las demás secciones. El cambio de ancho al abrir y cerrar el lateral volvió a medir la navegación.                                                                                                             |
| Ancho y altura efectivos equivalentes al zoom de 125 %, 150 % y 200 %                                        | El informe se adaptó sin desplazamiento horizontal de página.                                                                                                                                                                                                                                                      |
| Teclado, opción deshabilitada y paneles                                                                      | El menú abrió con el foco en la opción seleccionada. Se comprobó el cambio de panel con flecha y Enter y se confirmó que la opción deshabilitada quedaba fuera del recorrido. En el informe, escoger una sección le dio el foco y dejó visible su encabezado.                                                      |
| Guardado manual del informe                                                                                  | Sin cambios, Guardar quedó deshabilitado y no hubo solicitud. Con cambios, el doble clic produjo una solicitud y el botón quedó deshabilitado durante la carga. Tras un error simulado, navegar a la última sección y volver conservó la edición. El reintento guardó el borrador y volvió a deshabilitar Guardar. |
| Roles, Usuarios, Facultades y Materias                                                                       | Chips con texto, punto y colores de estado. La tabla conservó su desplazamiento interno en móvil. El diálogo de Roles usó la variante contenida de color primario.                                                                                                                                                 |
| Scrollbar nativo y Perfect Scrollbar                                                                         | Se comprobaron los colores calculados del control y la pista nativos en una tabla y del control de Perfect Scrollbar en el menú lateral. Cambiaron en vivo al alternar el tema.                                                                                                                                    |

## Regresiones y limitaciones

Se conservaron los contratos, el guardado del borrador, las fórmulas, los permisos y la autenticación. La cobertura de navegador se limita a Edge con datos simulados y tamaños de pantalla emulados. La matriz de zoom reprodujo el tamaño efectivo disponible para CSS.

## Pruebas y controles de calidad

| Control                     | Comando o entorno                                                                                                                                                                                                                 | Resultado                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Pruebas focalizadas         | `pnpm --filter aux-system-uatf-frontend test --pool=threads --maxWorkers=4 ResponsiveNavigation SectionNavigation StatusChip CoursesTable RoleEditDialog AttendancePage useReportDraft useReportSessionMetadata EnrollmentDetail` | 62 pruebas aprobadas en 9 archivos      |
| Suite de frontend           | `pnpm --filter aux-system-uatf-frontend test --pool=threads --maxWorkers=4`                                                                                                                                                       | 1.058 pruebas aprobadas en 131 archivos |
| TypeScript                  | `pnpm --filter aux-system-uatf-frontend exec tsc --noEmit --incremental false`                                                                                                                                                    | Aprobado                                |
| ESLint                      | `pnpm --filter aux-system-uatf-frontend lint`                                                                                                                                                                                     | Aprobado                                |
| Prettier                    | `pnpm --filter aux-system-uatf-frontend format` y comprobación explícita de la hoja de estilos y este documento                                                                                                                   | Aprobado                                |
| Espacios y finales de línea | `git diff --check`                                                                                                                                                                                                                | Aprobado                                |

Se usó el modo `threads` de Vitest porque el modo predeterminado no pudo renombrar archivos temporales en el entorno de ejecución de Windows.

El comando habitual `pnpm --filter aux-system-uatf-frontend build` llegó al prerenderizado y falló en `/dashboard`. La compilación de producción de la versión final pasó con Next.js en un directorio de salida limpio y con una copia temporal de la configuración TypeScript del proyecto. Completó el lint y la validación de tipos integrados, la generación de las 36 páginas y la optimización final.

## Veredicto

**IMPLEMENTADO Y VERIFICADO.** Las cinco correcciones están listas para una nueva revisión visual y funcional de SIGAD UATF.
