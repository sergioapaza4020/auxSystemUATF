# TOUR-UI-FIX · Ayuda contextual en el encabezado

Ayuda pasa del cuerpo de cada pantalla al encabezado principal del Vertical Layout, entre el selector de tema y el menú de usuario. El icono conserva las dimensiones y separación de las acciones de Materio, con el tooltip «Iniciar guía» y la etiqueta accesible «Iniciar guía de esta pantalla». La invitación de primera visita se mantiene donde se mostraba originalmente. El icono es el único acceso persistente a la guía.

## Resolución contextual

Las siete pantallas conservan su `TourLauncher` como punto de integración. El lanzador ofrece su acción al encabezado únicamente cuando está montado, la ruta coincide y los objetivos requeridos están listos. Las vistas siguen aplicando sus permisos, el rol efectivo de la matrícula y las comprobaciones de carga y error. El registro del layout valida además ruta, usuario y sesión. Por eso una cuenta con ambos roles recibe la guía de la matrícula abierta, y una pantalla sin registro visible no muestra el icono.

El diálogo de configuración tiene prioridad sobre el detalle de materia. Mientras su guía está disponible, el botón ocupa el hueco contiguo al tema, dentro del árbol accesible del diálogo MUI. Así el control puede recibir foco con el diálogo abierto y la barrera modal sigue protegiendo el resto de la página. Al cerrar el diálogo, el detalle recupera su acceso. Los cambios de materia, ruta o autenticación descartan el contexto anterior.

La acción inicia la misma instancia de Driver.js 1.14.0 bajo demanda. Conserva los objetivos, textos, orden, preferencias por usuario y versión, retorno del foco y pausa del autoguardado de informes. El filtro de eventos académicos también cubre el diálogo de configuración durante su guía. El último paso de Inicio sigue resaltando Ayuda, ahora en el encabezado.

El dashboard solo monta Vertical Layout. El Horizontal Layout queda fuera de las rutas de estas siete guías.

## Botones del popover

Anterior, Siguiente, Omitir y Finalizar usan el equivalente visual de `size="small"` de MUI v5, con tipografía de 13 px, padding reducido y una altura aproximada de 32 px. Conservan paleta, bordes, foco y estados hover de Materio. En pantallas táctiles, el área sensible se amplía con un pseudo-elemento de 6 px por arriba y por abajo. El margen y el ancho flexible del popover se aplican a los siete recorridos.

## Archivos

Rutas de código relativas a `apps/materio-dashboard/src`.

- `app/dashboard/layout.tsx` y `components/layout/vertical/NavbarContent.tsx` integran el registro contextual y ubican el icono junto al tema.
- `components/tours/TourContext.tsx` y `TourHelpButton.tsx` seleccionan y presentan el acceso del contexto activo.
- `components/tours/TourLauncher.tsx` registra la acción cuando la pantalla está lista y conserva las invitaciones y el ciclo de ejecución.
- `components/tours/TourRun.tsx` ajusta los controles del popover y aplica la protección compartida en configuración.
- `components/tours/TourContext.test.ts` cubre las siete guías, la prioridad modal, la matrícula, la ruta y la sesión.

## Verificación

Edge 158 ejecutó el build de producción contra una API sintética local con una cuenta de roles mixtos. Recorrió las siete guías hasta Finalizar. Se comprobó el reinicio, la invitación inicial, la prioridad del diálogo, el retorno del foco y la recuperación de Ayuda para la materia al cerrar el diálogo. Una ruta sin guía, el Skeleton, el error de carga y la vista sin permiso ocultaron Ayuda. Al reintentar la carga, el icono volvió a aparecer. También se comprobó su retirada al expirar la sesión y la limpieza de una guía activa al cambiar de materia.

| Comprobación                                                                     | Resultado                      |
| -------------------------------------------------------------------------------- | ------------------------------ |
| Pruebas focalizadas                                                              | 175 pruebas en 20 archivos.    |
| Suite frontend                                                                   | 1.110 pruebas en 138 archivos. |
| TypeScript, ESLint, Prettier y build de producción                               | Correctos.                     |
| `git diff --check`                                                               | Correcto.                      |
| Solicitudes académicas de escritura o generación de documentos durante las guías | 0.                             |

Edge comprobó el área ampliada de los botones con emulación táctil. Se verificó la ausencia de duplicados y el encaje de los controles en 1.366 × 900, 768 × 900, 375 × 812 y con zoom nativo de 200 % (viewport CSS de 320 × 400). El diálogo y el popover conservaron el foco con Tab, Shift+Tab, Enter y Escape. En informes, los intentos de guardar o descargar durante el recorrido conservaron el cambio pendiente sin enviar una solicitud.

- [Escritorio](evidencias-tour-ui-fix/escritorio-encabezado.png), [sidebar plegado](evidencias-tour-ui-fix/escritorio-sidebar-plegado.png) y [configuración](evidencias-tour-ui-fix/escritorio-configuracion.png).
- [Móvil](evidencias-tour-ui-fix/movil-encabezado.png) y [popover al 200 %](evidencias-tour-ui-fix/zoom-200-popover.png).
- [Registro de Edge](evidencias-tour-ui-fix/verificacion-edge.json).

**Veredicto.** El cambio queda implementado en `dev`. La verificación utilizó datos sintéticos y emulación móvil de Edge. Queda pendiente una comprobación con lector de pantalla y en un dispositivo táctil físico.
