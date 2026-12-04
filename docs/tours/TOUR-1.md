# TOUR-1 · Guías interactivas de SIGAD UATF

La primera fase incorpora guías para el inicio y la vista de materia del estudiante. Cada pantalla invita al usuario una vez por versión y conserva un botón **Ayuda** para iniciar o repetir el recorrido.

## Biblioteca y arquitectura

Se seleccionó **Driver.js 1.14.0**, con licencia MIT, tipos TypeScript y cero dependencias de ejecución. Su API DOM es independiente de React. Next.js 14 App Router renderiza los controles como componentes cliente y solicita el módulo del recorrido al aceptar la invitación o al pulsar Ayuda. La instancia accede al DOM dentro de un efecto, después del montaje. [Proyecto oficial](https://github.com/nilbuild/driver.js) · [Configuración oficial](https://driverjs.com/docs/configuration).

| Archivo                                                   | Responsabilidad                                                                    |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/components/tours/tour-registry.ts`                   | Versiones, rutas, encabezados requeridos, textos y objetivos opcionales.           |
| `src/components/tours/TourLauncher.tsx`                   | Ayuda, invitación, preparación de la vista y carga dinámica.                       |
| `src/components/tours/TourRun.tsx`                        | Driver.js, estilo Materio y limpieza al cerrar o desmontar.                        |
| `src/components/tours/tour-storage.ts`                    | Preferencias por usuario, recorrido y versión.                                     |
| `src/components/tours/tours.test.ts` y `TourRun.test.tsx` | Cobertura automatizada del registro, disponibilidad, persistencia y ciclo de vida. |

El recorrido se monta junto a su pantalla. La rama de estudiante de la matrícula conserva las verificaciones existentes. El launcher espera al encabezado real y a que se retiren los marcadores de carga académica. Si falla la consulta principal de calificaciones, el **Reintentar** existente vuelve a habilitar la guía tras una respuesta satisfactoria. Los objetivos son atributos `data-tour` estables y el registro filtra los pasos opcionales antes de iniciar.

## Recorridos

| Pantalla                                                        | Orden                                                                                                                                                                       |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio, `/dashboard`                                            | Bienvenida centrada, encabezado, menú, Mis materias, primera tarjeta disponible, perfil y Ayuda. El menú usa el control de la barra superior cuando el sidebar está oculto. |
| Materia del estudiante, `/dashboard/enrollments/[idEnrollment]` | Encabezado académico, calificaciones disponibles, registro de asistencia disponible, controles de navegación entre secciones y cierre centrado.                             |

## Persistencia y ciclo de vida

La clave `sigad:tour:<idUsuario>:<idTour>:v<versión>` guarda si se ofreció la invitación y si se completó el recorrido. **Ahora no**, **Omitir** y Escape permiten volver a empezar desde Ayuda. Una repetición conserva la finalización previa. Si el navegador bloquea el almacenamiento, las preferencias duran hasta recargar la aplicación. Los estados se guardan en el navegador de cada dispositivo.

El desmontaje cancela una importación pendiente para esa pantalla, desconecta el observador y destruye la instancia activa. Los cambios de ruta, materia o sesión interrumpen la guía sin registrar finalización. El recorrido consume los datos de la vista y utiliza los controles en modo explicativo.

## Accesibilidad y Materio

El popover toma la tipografía, la paleta, la sombra y los radios del tema MUI. Los colores siguen las variables de Materio al cambiar de modo. Driver.js gestiona el foco inicial, la navegación circular con **Tab** y **Shift+Tab**, Escape y la superposición. **Enter** activa el botón enfocado. La guía devuelve el foco a **Ayuda** cuando se cierra en la misma pantalla. El diálogo expone nombre y descripción, anuncia el progreso y respeta la preferencia de movimiento reducido. Los controles tienen una altura mínima de 44 px y el popover ajusta su ancho al viewport.

## TOUR-2

Registrar cada futura guía de auxiliar con sus condiciones de disponibilidad y sus objetivos de pantalla. Incrementar la versión cuando una revisión relevante justifique volver a invitar a quienes ya usaron la guía.

## Integración por área

- Inicio y tarjetas en `src/views/principal/Principal.tsx` y `src/components/principal/EnrollmentCard.tsx`.
- Objetivos del layout en `src/components/layout/vertical/Navigation.tsx`, `src/components/layout/vertical/NavToggle.tsx` y `src/components/layout/shared/UserDropdown.tsx`.
- Materia del estudiante en `src/app/dashboard/enrollments/[idEnrollment]/(overview)/page.tsx`, `src/views/admin/enrollments/EnrollmentDetail.tsx`, `src/views/admin/enrollments/EnrollmentHeader.tsx` y las vistas `StudentEnrollmentView.tsx` y `StudentGradesView.tsx` dentro de `src/views/admin/enrollments/grades-card`.
- Navegación y asistencia en `src/components/SectionNavigation.tsx` y `src/views/attendance/StudentAttendanceCheckIn.tsx`.
- Dependencia declarada en `apps/materio-dashboard/package.json` y resuelta en `pnpm-lock.yaml`.

Para replicar la validación funcional, entra al inicio con una cuenta de prueba, acepta la invitación, recorre los pasos y vuelve a iniciarla desde Ayuda. Abre luego una materia de estudiante desde una tarjeta y desde el menú lateral. Repite por URL directa con una respuesta de calificaciones demorada, un error recuperable mediante **Reintentar** y una materia sin esquema. Comprueba que elegir otra materia cierra el diálogo y que al cambiar de usuario se ofrece una invitación independiente. La validación backend queda fuera del cambio, que se limita al frontend.

## Regresión

| Comprobación        | Resultado                                   |
| ------------------- | ------------------------------------------- |
| Tests focalizados   | 33 pruebas en 6 archivos.                   |
| Suite frontend      | 1.082 pruebas en 135 archivos.              |
| TypeScript          | `tsc --noEmit` correcto.                    |
| ESLint y Prettier   | Comprobaciones completas correctas.         |
| Build de producción | Next.js 14.2.35 compiló y generó las rutas. |
| `git diff --check`  | Sin errores de whitespace.                  |

En Windows, Vitest necesitó un directorio temporal en el workspace para poder renombrar su caché. El build final se ejecutó fuera del sandbox tras un error de permisos al regenerar `.next`. La verificación de navegador se ejecuta sobre el build de producción con respuestas sintéticas servidas en loopback.

## Evidencias en Edge

Las capturas corresponden a una cuenta y matrículas sintéticas en Edge 158. Los recorridos se verificaron con ratón y teclado, con actualización del tema durante un paso y con cambio de materia durante una guía. En la prueba de inicio, pulsar **Iniciar guía** cargó el JavaScript diferido sin solicitudes adicionales a la API académica. La sesión de navegador tampoco realizó escrituras académicas.

| Evidencia                                                     | Escenario                                                                                |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Invitación](evidencias/01-invitacion-escritorio.png)         | Primera visita en escritorio, antes de abrir el overlay.                                 |
| [Menú lateral](evidencias/02-menu-escritorio.png)             | Sidebar real resaltado en escritorio.                                                    |
| [Calificaciones](evidencias/03-calificaciones-escritorio.png) | Paso sobre la sección real de una matrícula de estudiante.                               |
| [Tablet](evidencias/04-tablet-oscuro.png)                     | Bienvenida en tema oscuro con viewport de 800 × 1.000.                                   |
| [Móvil](evidencias/05-menu-movil-oscuro.png)                  | Resaltado del control real del menú con viewport de 390 × 844.                           |
| [Reflujo a 320 px](evidencias/06-ventana-320px.png)           | Zoom nativo de Edge al 200 % en una ventana de 640 × 800, con viewport CSS de 320 × 400. |

Se comprobó la operación de **Tab**, **Shift+Tab**, **Enter** y **Escape**, el foco devuelto a Ayuda, el cierre por navegación y el salto de pasos cuando una materia carece de esquema o asistencia disponible. La validación de accesibilidad cubre el foco, el nombre del diálogo en el árbol de accesibilidad de Edge y el contraste de 6,60:1 del botón principal en modo oscuro. Queda pendiente una comprobación con lector de pantalla.

## Veredicto

TOUR-1 queda implementado en el frontend de `dev` con dos recorridos y una base reutilizable para ampliar el registro.
