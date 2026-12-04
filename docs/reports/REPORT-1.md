# REPORT-1 · Preparación del informe semestral

## Integración

El acceso se encuentra en el detalle de la matrícula de auxiliar. La ruta `/dashboard/enrollments/:idEnrollment/reports` permite cambiar entre las asignaciones autorizadas. Usa Axios de la aplicación, `SectionNavigation`, `DateField` y el tema Materio. Las seis secciones comparten el mismo borrador. Datos generales, Horarios, Sesiones registradas, Información complementaria, Calificaciones y asistencias, y Revisión y documentos.

El backend usa una matrícula activa de rol `ASSISTANT` y comprueba que pertenezca al usuario autenticado. Admite matrículas históricas que siguen activas. El permiso base existente es `enrollment.get-students-by-enrollment`. Además, `grade.get-by-enrollment` habilita la lectura de notas y `attendance.session.get-by-enrollment` habilita la consulta de sesiones y sus datos complementarios. El permiso global de SUPERADMIN sigue sujeto a la pertenencia a la matrícula dentro de Informes.

## Borrador y API

`AcademicReportDraft` guarda campos manuales en JSONB con `schemaVersion`, `version` y fechas. La restricción única incluye matrícula, auxiliar, materia, semestre y grupo. Una reasignación o un cambio de grupo selecciona otra clave y conserva los datos previos bajo su identidad original. Si se desactiva una matrícula, su borrador no es accesible mientras siga inactiva. La eliminación física de una matrícula elimina sus borradores por la FK. Las sesiones académicas históricas siguen la asociación original del modelo de asistencia a la matrícula. El catálogo no conserva versiones históricas del grupo de una materia.

| Método y ruta                                     | Resultado                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET `/api/reports/contexts`                       | Asignaciones autorizadas, con grupo y semestre                                               |
| GET `/api/reports/contexts/:idEnrollment`         | Contexto actual, borrador o `null`, sesiones, referencias huérfanas y revisión por documento |
| PATCH `/api/reports/contexts/:idEnrollment/draft` | Crea con versión 0 o actualiza con la última versión recibida. Devuelve el borrador guardado |

PATCH exige el `contextKey` devuelto por GET. `fields` contiene solo los valores que se quieren editar. Un campo omitido conserva su valor, una cadena vacía se guarda como vacía y `null` elimina la propiedad. `schedules` reemplaza la lista completa. `classes` contiene operaciones por ID estable de sesión, en el formato `{ sessionId, changes }`. `changes: null` borra los datos locales de esa sesión, incluso si ya no existe. Se rechazan propiedades desconocidas, fechas y horas inválidas, duplicados de sesión y escrituras sobre IDs de sesión ajenos.

La transacción bloquea la matrícula, revalida pertenencia e identidad y compara la versión antes de escribir. La versión avanza con cada PATCH exitoso. Un HTTP 409 informa `REPORT_DRAFT_VERSION_CONFLICT`, `REPORT_CONTEXT_CHANGED` o `REPORT_SESSION_UNAVAILABLE`. El cliente conserva la edición local, detiene el autoguardado en conflicto y permite recargar aceptando el descarte local. El guardado manual y el autoguardado usan el mismo PATCH. El autoguardado espera un segundo, mantiene una solicitud en curso y compara cambios posteriores con los datos que envió. Tras un fallo, el usuario conserva sus cambios mientras la vista esté abierta y puede reintentar. La vista advierte al cambiar de contexto, seguir enlaces o cerrar/recargar en el navegador con cambios pendientes.

## Formulario actualizado

- La carrera de presentación se elige entre carreras activas del módulo de carreras. Informes expone solo identificadores y nombres tras autorizar la matrícula. Se sugiere la carrera asociada cuando es única. Un ID guardado que deja de estar disponible se muestra como pendiente de corrección. El nombre del docente es editable, se inicializa con los docentes del semestre registrados y se guarda sin espacios externos. Ambos valores pertenecen al borrador.
- Las clases planificadas comienzan en 40 cuando no hay un valor anterior. El campo admite enteros entre 0 y 10000. Un cálculo de cumplimiento requiere un denominador positivo.
- Se muestran dos horarios presenciales. Los días internos son MON, TUE, WED, THU, FRI y SAT. Las franjas son 07:45–10:00, 10:00–12:15, 14:00–16:15, 16:15–18:30 y 18:30–20:45. Se admiten borradores parciales y se exigen ambos horarios válidos para la revisión del informe final. Cada horario tiene un selector de día y uno de franja. La selección se guarda como horas de inicio y fin. Se permiten franjas del mismo día si no se solapan, incluidas las adyacentes. Los ambientes se editan en Información complementaria.
- En sesiones se muestran y editan por separado el tema y la actividad desarrollada, persistidos en la sesión de asistencia por su ID. Tema y actividad no se copian al borrador ni se reemplazan uno por otro. La casilla conserva el booleano por ID de sesión. El valor predeterminado sigue la política anterior. Una sesión computable cuenta inicialmente si tiene registros y se puede incluir expresamente en el informe. Las sesiones que la política académica considera no computables tienen la casilla desactivada.
- Se mantienen comunicación, plataforma, ambientes y aclaración opcional sobre suspensiones. Se retiran enlaces, observaciones generales, justificaciones, actividad y observación manual por clase, duración editable y gestión manual de anexos.

La lectura proyecta los campos vigentes del JSONB y la versión existente. Reconoce días históricos en español y horas compatibles de los dos primeros horarios. Señala días, horas, modalidades y horarios adicionales que necesitan revisión sin escribir al leer. Guardar otra sección conserva esos valores históricos en almacenamiento. Guardar los horarios sustituye la lista activa por los dos declarados y conserva los valores históricos que requerían revisión en el JSONB. Los campos retirados quedan fuera del PATCH, de la interfaz y del mapper. El esquema físico y el control optimista conservan su formato. Tema y actividad se guardan mediante la API de asistencia, separada del guardado versionado del borrador.

## Datos y preparación de documentos

El contrato interno combina `ReportContextService.read`, `ReportDraftData` y `prepareReportDocuments`. La lectura automática proyecta la identidad del auxiliar y la asignatura, carreras y facultades vinculadas, docentes del mismo semestre y estudiantes con matrícula activa. Las notas y ponderaciones vienen del resumen académico existente. Los valores nulos de ese resumen se mantienen como pendientes; los valores numéricos, incluido cero, se conservan sin una segunda validación de actividades en el módulo de informes.

Asistencia conserva modalidad y estado de cada sesión. La UI presenta «Sin tema» cuando el campo original es nulo o vacío. Las clases DSA candidatas usan las sesiones computables según la política existente que tengan registros o confirmación manual para el informe. Una exclusión manual solo afecta al informe. Las sesiones nuevas se incluyen en la siguiente lectura. Las selecciones de asistencia de sesiones eliminadas se señalan por ID y se pueden quitar. Para consultar detalle individual se reutilizará `GET /api/attendances/sessions/:idSession`, con su permiso específico.

La regla de asistencia para calificaciones cuenta sesiones manuales y sesiones de autorregistro cerradas conformes a la política académica. El cálculo vigente usa la nómina activa y pondera permisos según el esquema de evaluación del auxiliar. Una sesión computable puede carecer de registros explícitos. El informe deja pendiente el promedio institucional hasta definir qué significa clase impartida, cómo tratar una sesión sin registros o con permisos y cómo ajustar el denominador para altas tardías. El modelo operativo usa la matrícula activa al consultar y la fecha de creación por sí sola no establece la fecha de incorporación efectiva.

En la preparación semestral, «Guardar todos los cambios» coordina primero el guardado versionado del borrador y luego las sesiones modificadas. Los metadatos de clases permanecen localmente por ID hasta confirmación del servidor; si una sesión falla, las demás confirmadas no se repiten al reintentar. Los valores previos enviados a la API detectan ediciones concurrentes. Las descargas esperan a que ambos recursos estén guardados.

### Inventario preliminar de marcadores

Las cuatro plantillas oficiales no estaban disponibles en el repositorio durante esta fase. Los nombres entre corchetes corresponden a los ejemplos del encargo. Las otras filas describen campos candidatos. La obligatoriedad es provisional hasta cotejar los cuatro archivos.

| Marcador o campo                                  | Fuente                                           | Transformación                                     | Obligatoriedad provisional                      | Documento                             |
| ------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| `[NOMBRE MATERIA]`, sigla y grupo                 | Course                                           | Proyección del registro académico                  | Necesaria                                       | Los cuatro                            |
| `[NOMBRE Y APELLIDOS DEL AUXILIAR]`               | User                                             | Unir nombre y apellidos                            | Necesaria                                       | Los cuatro                            |
| Semestre y gestión                                | Semester                                         | Mostrar período y año                              | Necesaria                                       | Los cuatro                            |
| Fecha, destinatario y cargo                       | Campos del borrador                              | Fecha ISO para formateo posterior, texto           | Fecha y destinatario necesarios. Cargo opcional | Carta, fecha también en informe final |
| CI y RU                                           | User                                             | Conservar como texto                               | Necesaria                                       | Carta                                 |
| `[NUMERO CLASES]`                                 | Sesiones y planificación                         | Separar planificadas de candidatas para el informe | Necesaria                                       | DSA e informe final                   |
| Fecha, tema y [ACTIVIDAD CLASE]                   | Sesión                                           | Fecha, `topic` y `activity` se leen por separado   | Fecha requerida                                 | DSA e informe final                   |
| `[LISTA FINAL DE CALIFICACIONES DE ESTUDIANTES]`  | Nómina, criterios, actividades y resumen oficial | Tabla dinámica futura. Conservar faltantes         | Necesaria                                       | DSA e informe final                   |
| Horario, ambiente y modalidad prevista            | Lista de horarios del borrador                   | Filas con día y horas                              | Horario necesario                               | Informe final                         |
| Comunicación, plataformas, enlaces y aclaraciones | Campos del borrador                              | Texto y referencias                                | Comunicación necesaria                          | Informe final                         |
| Prácticas y solucionarios                         | Datos académicos y anexos futuros                | Integración prevista en fases posteriores          | Por confirmar                                   | Informe final                         |
| Detalle de prácticas y asistencias                | Actividades y asistencia                         | Tablas dinámicas futuras                           | Por confirmar                                   | Informe final                         |

## Migración y pruebas

Revisar y programar `1796140800000-AcademicReportDrafts` antes del despliegue. Es aditiva y su reversión exige una transacción y una tabla vacía para preservar borradores. La prueba HTTP y de migración se activa con `REPORT_TEST_PG_BIN` apuntando al directorio de binarios PostgreSQL de Windows. Reutiliza el clúster temporal de pruebas del repositorio, con datos sintéticos en localhost.

```powershell
$env:REPORT_TEST_PG_BIN = Split-Path (Get-Command psql).Source
pnpm --filter aux-system-uatf-backend test --runInBand reports-postgres.spec.ts
pnpm --filter aux-system-uatf-frontend test useReportDraft EnrollmentDetail
```

En la revisión interactiva, abrir una matrícula propia en dos pestañas, guardar campos distintos y comprobar que la segunda pestaña detecta el conflicto y conserva el texto visible. Confirmar la recuperación después de cerrar y volver a entrar, el estado de red fallida y la advertencia de salida. Revisar las seis secciones en escritorio, tableta y móvil, teclado, movimiento reducido y temas claro y oscuro.

El contrato documental actualizado se describe en REPORT-2. El promedio institucional y la incorporación de anexos se tratarán en sus fases correspondientes.
