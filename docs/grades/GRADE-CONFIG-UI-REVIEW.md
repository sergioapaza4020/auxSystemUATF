# GRADE-CONFIG-UI-REVIEW

## Objetivo y punto de partida

Revisar en `dev` las pantallas de evaluación flexible del auxiliar y del estudiante. El punto de partida fue `a639db2` con los cambios locales de GRADE-CONFIG-1B. La revisión conserva ese trabajo.

## Línea base y reproducción

Se montaron componentes de producción en un navegador Edge con el tema y el layout Materio, compilados con Vite y alimentados con datos sintéticos. El montaje inicial de la vista estudiantil medía 689 px de ancho a 375 px. Esa medición se reprodujo únicamente con un montaje incompleto del layout, como se detalla más abajo. En la edición de un laboratorio informativo con el criterio marcado como bloqueado, el interruptor de promedio seguía habilitado y ambos interruptores carecían de una descripción asociada. El backend ya bloquea el cambio de participación cuando el criterio tiene notas. El catálogo reconoció «  LABORATORIO  » como duplicado en escritorio, tablet y móvil.

- [Vista estudiantil anterior](evidencias-ui/antes-student-375-oscuro-1.png)
- [Edición anterior del laboratorio](evidencias-ui/antes-activity-375-oscuro-1.png)
- [Mediciones de la línea base](evidencias-ui/antes.json)

Con el layout raíz completo, la vista estudiantil se ajustó al viewport. El desbordamiento inicial se originó en el montaje de prueba y se descartó como defecto de la aplicación. Al desplazar el diálogo hasta el catálogo a 375 px, el rótulo «Defensa oral (personalizado)» ocupaba 163 px dentro de una caja de 152 px con una sola línea. El mismo recorte ocultaba parte de los nombres largos.

- [Catálogo móvil antes del ajuste](evidencias-ui/catalogo-base-config-375-claro-1.png)

## Correcciones

- El diálogo de edición usa el recuento de calificaciones del criterio, ya devuelto por la API, para deshabilitar el interruptor de promedio. Conserva su valor, explica el motivo del bloqueo y permite cambiar la selección de informes. La creación de una actividad conserva ambos controles disponibles.
- Los dos interruptores tienen ayudas independientes asociadas mediante `aria-describedby`. La ayuda de informes aclara que se aplican las reglas y secciones de cada documento.
- Las filas del catálogo permiten que el nombre se ajuste en varias líneas. En Edge, «Defensa oral (personalizado)» pasó de necesitar 163 px en una caja de 152 px a ocupar los 152 px disponibles sin recorte.

[Evidencia del catálogo corregido](evidencias-ui/catalogo-final-config-375-claro-1.png) · [Edición con el bloqueo visible](evidencias-ui/despues-activity-375-oscuro-1.png)

## Pantallas y casos verificados

| Pantalla | Evidencia |
| --- | --- |
| Configuración del auxiliar | Se verificaron Laboratorio, el catálogo personalizado, la detección de nombres equivalentes y el porcentaje actual en la ruta real compilada. [Escritorio](evidencias-ui/next-config-1366.png) · [Tablet](evidencias-ui/next-config-768.png) · [Móvil](evidencias-ui/next-config-375.png) |
| Planilla | La nota informativa de 92,5 aparece junto a la nota ponderada de 80. El aporte de 16 sobre 20 corresponde a la actividad ponderada. [Planilla en escritorio](evidencias-ui/next-grades-1366.png) · [Planilla en móvil](evidencias-ui/next-grades-375.png) |
| Estudiante | Se observaron la Práctica 1, Laboratorio de redes y Defensa final. La nota informativa de 92,5 conserva la etiqueta textual y el acumulado institucional de la práctica permanece en 80/100 en el escenario sintético. [Móvil oscuro](evidencias-ui/despues-student-375-oscuro-1.png) · [Ruta de producción](evidencias-ui/next-student-375.png) |
| Zoom nativo | Edge aplicó un factor de 2 con `chrome.tabs.setZoom`. El diálogo quedó en 683 px CSS y el documento conservó ese mismo ancho. [Captura](evidencias-ui/zoom-nativo-200.png) · [Medición](evidencias-ui/zoom.json) |

La revisión en claro y oscuro utilizó los tokens de Materio. Se comprobó el foco dentro del diálogo de edición usando Tab y Shift+Tab. Enter en el campo duplicado mantuvo el rechazo y Escape cerró el diálogo móvil. Los errores de duplicado permanecen asociados al campo. La etiqueta de nota informativa comunica el estado mediante texto y la ayuda del bloqueo sigue legible con el interruptor deshabilitado. La revisión carece de una sesión con lector de pantalla.

## Tours y Ayuda

TOUR-2 y TOUR-3 se iniciaron desde Ayuda en las rutas compiladas y llegaron al sexto paso. Ayuda sigue situada junto al selector de tema y se integra al árbol del diálogo mientras está abierto. Los botones del popover conservaron sus estilos compactos. El registro de red de estas guías contiene cero operaciones de escritura.

[TOUR-2](evidencias-ui/next-tour-2.png) · [TOUR-3](evidencias-ui/next-tour-3.png) · [Mediciones y escrituras observadas](evidencias-ui/produccion.json)

## Recorrido con escritura en PostgreSQL desechable

Edge abrió las rutas reales con Next.js compilado. La sesión y los datos de matrícula se suministraron con un adaptador sintético local. Los controladores de catálogo, actividades y calificaciones fueron los de NestJS, conectados a un clúster PostgreSQL 16 desechable en localhost.

1. El auxiliar creó «Proyecto visual», guardó el esquema y volvió a abrirlo. Se verificó la asociación en PostgreSQL.
2. Desde la planilla seleccionó Laboratorio y creó «Laboratorio visual». Desactivó promedio e informes y comprobó los dos valores almacenados.
3. En Laboratorio de redes registró 92,5 y guardó en la planilla. El estudiante abrió su matrícula y vio 92,5 con «No cuenta para el promedio». La nota persistida coincidió con lo mostrado.
4. Las pruebas de integración del backend comprobaron que el resultado ponderado se conserva al registrar notas informativas y que el servidor rechaza cambios de participación en criterios con notas.

[Esquema reabierto](evidencias-ui/pg-configuracion-guardada.png) · [Formulario de actividad](evidencias-ui/pg-actividad-informativa.png) · [Nota guardada](evidencias-ui/pg-nota-registrada.png) · [Consulta del estudiante](evidencias-ui/pg-nota-estudiante.png) · [Solicitudes de escritura](evidencias-ui/escrituras.json)

## Verificaciones técnicas

- Pruebas focalizadas de interfaz y tours. 78 aprobadas. Suite completa final del frontend. 1.114 aprobadas en 138 archivos.
- Pruebas NestJS de configuración, auditoría y planilla en PostgreSQL 16 desechable. 21 aprobadas, más una prueba integral de escritura en Edge que consultó los valores persistidos.
- TypeScript, ESLint y Prettier del frontend aprobados. Se compiló Next.js en modo producción con API limitada a localhost. `git diff --check` pasó.
- Se preservaron las reglas académicas, entidades, migraciones, permisos, auditoría y plantillas DOCX.

## Archivos de implementación

- `apps/materio-dashboard/src/views/admin/enrollments/ActivityForm.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityForm.test.ts`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityFormDialog.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/ActivityManagementDialog.tsx`
- `apps/materio-dashboard/src/views/admin/enrollments/EnrollmentDetail.tsx`
- `apps/materio-dashboard/src/views/admin/grade-schemes/components/GradeSchemeItemsEditor.tsx`

## Limitaciones y veredicto

La sesión de navegador usó identidades sintéticas y una API local, con los flujos de escritura académica conectados a NestJS y PostgreSQL desechable. Los recorridos de conflicto de versión y permisos se apoyaron en la cobertura automatizada existente. La revisión de accesibilidad combinó teclado y comprobaciones del DOM. Falta una sesión con lector de pantalla.

Veredicto favorable para los flujos esenciales del auxiliar y del estudiante. El recorrido verificó el guardado y la reapertura del esquema, la creación de una actividad, la consulta de su estado y la persistencia de una nota informativa. Los recorridos de ayuda y el zoom se verificaron en las rutas compiladas. Los cambios y evidencias quedaron en el árbol de trabajo de `dev`.
