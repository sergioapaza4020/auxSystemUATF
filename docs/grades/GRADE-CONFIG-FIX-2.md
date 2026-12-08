# GRADE-CONFIG-FIX-2

## Causa raíz

La consulta `getTypes` de `assistant-grade-schemes.service.ts` y la validación de `assistant-grade-items.ts` limitaban los tipos globales mediante `isAssistantGradeItem`. El mismo filtro se aplicaba en `AssistantGradeSchemeDialog.tsx` y `AssistantGradeSchemeForm.tsx`. La creación también rechazaba nombres reconocidos por la lista fija, aunque el registro correspondiente no estuviera disponible. En el árbol revisado la lista ya reconocía el nombre Laboratorio. La reproducción y la verificación se hicieron con datos sintéticos.

## Catálogo y reutilización

La consulta conserva la matrícula activa y el contexto de curso, paralelo y semestre. Devuelve los Grade Items globales activos reutilizables y los tipos activos propios de ese contexto. Los nombres visibles se comparan con normalización Unicode, minúsculas y espacios consolidados. La creación devuelve un conflicto que permite identificar el tipo reutilizable cuando está disponible. Para un nombre reservado o inactivo se muestra un aviso genérico.

El diálogo usa un Autocomplete con scroll y teclado. Busca sobre el conjunto autorizado completo y muestra el ámbito global o personalizado. La distribución debajo conserva los criterios seleccionados y sus ponderaciones. Los criterios retirados que ya forman parte del esquema pueden conservarse y siguen identificados. La tabla administrativa ya usa búsqueda global, ordenación y paginación local. Sus tamaños son 10 y 20. El selector conserva el scroll y la búsqueda para evitar cortar los resultados del catálogo contextual.

## Retiro de tipos históricos

`GradeItem` tiene `idGradeItem` generado y carece de columna de código. Los tres nombres se identifican por igualdad normalizada en el ámbito global. La migración obtiene las filas concretas de cada instalación y conserva sus IDs. La FK vigente vincula `grade_scheme_details.id_grade_item` con `grade_items.id_grade_item` mediante `NO ACTION`. Las actividades y las notas conservan sus relaciones con el detalle del esquema.

La migración TypeORM `1796601700000-RetireLegacyGradeItems.ts` desactiva Parciales, Examen final y Segundo turno y rechaza su incorporación a nuevos detalles, incluso desde el flujo administrativo. Se conservan los criterios existentes, las actividades, los porcentajes y las notas. El servicio de actividades rechaza nuevas actividades en esos tipos. La reversión automática se bloquea porque se desconoce qué registros globales estaban desactivados antes de la migración.

El seed omite los tres tipos. Si una distribución de demostración heredada dependía de alguno, se omite la distribución completa en una base nueva para evitar porcentajes incompletos. Las distribuciones preexistentes conservan sus detalles. Los encabezados de esas distribuciones siguen disponibles para las referencias del seed de cursos.

TOUR-2 subió a la versión 3 y apunta al buscador. Los filtros especializados de informes y las reglas de cálculo conservan sus contratos.

## Pruebas y evidencia

- Suite frontend completa. 1.114 pruebas aprobadas en 138 archivos. La suite focalizada pasó 57 pruebas. La cobertura del selector incluye catálogos vacíos, de 20 y de más de 20 resultados. Busca el último elemento, normaliza mayúsculas y espacios y usa el ID de la opción contextual seleccionada.
- Backend relacionado. 72 pruebas aprobadas y una prueba opcional omitida en seis suites. La nueva ejecución sobre el código final de catálogo, migraciones y seed aprobó 32 pruebas.
- Migración sobre PostgreSQL 16 desechable. Se conservaron la referencia a Parciales, la ponderación de 100 y la nota de 92,50. Los tres tipos quedaron inactivos y se rechazó una nueva asociación a Examen final.
- Integración Edge, Next.js compilado y NestJS local. Se buscó «  LABORATORIO  » en un catálogo con 24 tipos globales adicionales y un personalizado, se seleccionó con teclado y se reutilizó el ID sin emitir un POST de tipos. Se guardó y reabrió el esquema, se creó una actividad informativa y se guardó y consultó la nota 92,5 como estudiante. PostgreSQL conservó un único registro de Laboratorio.
- TypeScript, ESLint, Prettier, los builds de frontend y backend y `git diff --check` pasaron.
- El paquete de cálculos aprobó sus dos pruebas. Las suites de informes y de actividades cubrieron la regresión del backend.

[Buscar Laboratorio](evidencias-grade-config-fix-2/laboratorio-busqueda.png) · [Esquema guardado](evidencias-grade-config-fix-2/pg-configuracion-guardada.png) · [Actividad informativa](evidencias-grade-config-fix-2/pg-actividad-informativa.png) · [Nota en la vista estudiantil](evidencias-grade-config-fix-2/pg-nota-estudiante.png) · [Escrituras HTTP](evidencias-grade-config-fix-2/escrituras.json)

### Interfaz y tours

Edge verificó el buscador en escritorio y en móvil y tablet con tema oscuro. Los dos tours completaron seis pasos cada uno, también al 200 % de zoom nativo. Los registros de las guías contienen cero escrituras.

[Buscador de escritorio](evidencias-grade-config-fix-2/selector-1366.png) · [Buscador móvil oscuro](evidencias-grade-config-fix-2/selector-375.png) · [Zoom nativo](evidencias-grade-config-fix-2/zoom-nativo-200-config.png) · [TOUR-2 al 200 %](evidencias-grade-config-fix-2/zoom-tour-2.png) · [TOUR-3 al 200 %](evidencias-grade-config-fix-2/zoom-tour-3.png) · [Medición y escrituras de los tours](evidencias-grade-config-fix-2/zoom.json)

## Limitaciones y veredicto

La búsqueda local se validó con más de 20 tipos y devuelve todo el conjunto autorizado. La prueba de navegador usó matrículas e identidades sintéticas. Las escrituras reales de prueba se hicieron exclusivamente sobre PostgreSQL desechable. La migración queda disponible en el repositorio para su aplicación por el proceso autorizado.

Veredicto favorable. Laboratorio se encontró y se reutilizó en la interfaz sin crear otro registro. Los otros tipos autorizados siguen disponibles para su contexto. Los tres tipos globales retirados conservaron las referencias y notas de los esquemas existentes. Los cambios y las evidencias quedaron en el árbol de trabajo de `dev`.
