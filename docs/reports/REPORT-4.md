# REPORT-4 — Informe DSA

## Implementación

La descarga usa `GET /api/reports/contexts/:idEnrollment/documents/dsa`, protegida por `enrollment.get-students-by-enrollment`. Confirma `contextKey` y versión del borrador como las descargas de REPORT-3. La respuesta es DOCX, con `Cache-Control: no-store` y un nombre saneado. Se utiliza la plantilla DSA registrada en REPORT-2. No se cambian plantillas.

La pantalla Revisión y documentos ofrece la descarga DSA. Antes de pedirla, guarda y confirma cambios pendientes, y valida las necesidades básicas del contrato. Errores HTTP siguen el tratamiento binario ya implementado.

## Datos y reglas operativas

- Materia, sigla, grupo, gestión, carrera, docente, auxiliar, estudiantes, evaluaciones y sesiones proceden de la lectura académica autorizada y del borrador de la matrícula elegida.
- La tabla de calificaciones utiliza sin revalidación el resumen del servicio académico común. Cero, resultados pendientes y resultados finales coinciden con ese servicio; el DSA no añade una exigencia de una calificación individual por cada actividad.
- La tabla de clases se ordena por fecha e ID. Incluye sesiones computables y utiliza `attendance_sessions.topic` en Tema y `attendance_sessions.activity` en Actividad; los campos son independientes y opcionales. La duración declarada por el informe es 135 minutos.
- El número de clases realizadas no usa el checkbox de asistencia. Se basa en sesiones que la política de asistencia marca computables.
- El promedio operativo de asistentes promedia los presentes por sesión computable seleccionada con checkbox y con registros. Las sesiones sin registros no se cuentan como cero. Esta es una definición para el informe, no una regla institucional confirmada. Si no hay sesiones con registros, la plantilla no puede completar el campo requerido y la descarga se rechaza.
- Clases planificadas provienen del borrador, con 40 como valor inicial ya establecido en REPORT-1. El porcentaje requiere un denominador positivo y no se limita a 100%.
- El modelo actual no clasifica explícitamente actividades evaluativas como prácticas emitidas. No se inventa un conteo de prácticas ni un porcentaje. Las secciones oficiales de prácticas y solucionarios permanecen en la plantilla para completar posteriormente en Word.

## Limitaciones

El modelo de sesión expone estado computable, cantidades agregadas y conteos, pero no un registro horario consistente para desempatar clases del mismo día. En ese empate se usa el ID estable. La plantilla requiere información de asistencia para el campo de promedio. Estudiantes, grupos y calificaciones continúan limitados a los datos y permisos de los servicios académicos existentes.

REPORT-5 debe resolver anexos y cualquier composición de enunciados o solucionarios solo a partir de fuentes académicas autorizadas.

## REPORT-4-FIX — Estado de verificación

### Build frontend

- **IMPLEMENTADO Y VERIFICADO.** `pnpm --filter aux-system-uatf-frontend build` pasó con la configuración normal después de ejecutarse con permisos ampliados. Next compiló, verificó tipos, generó las 35 páginas estáticas y completó los traces.
- La ejecución inicial falló al crear directorios en `.next` con `EPERM`. No había procesos Node activos identificados en la sesión. El build elevado terminó correctamente, por lo que el fallo inicial corresponde al permiso de escritura del entorno restringido.
- **PENDIENTE.** Probé un distDir temporal en la caché del proyecto. Allí también apareció `EPERM` durante creación de directorios. Además, una de las ejecuciones intentó descargar Inter desde Google Fonts y la red restringida devolvió `ENOTFOUND`. Esta vía aislada no sustituye el build normal que sí terminó correctamente.

### Endpoint y PostgreSQL

- **IMPLEMENTADO Y VERIFICADO.** La suite Reports con PostgreSQL temporal prueba una descarga HTTP DSA exitosa con criterio de Prácticas, actividades vigentes, notas cero registradas, sesión y marca PRESENTE. Comprueba DOCX y MIME válidos, acceso denegado sin permiso, y que borrador, calificaciones y asistencias permanezcan intactos. Pasaron 7 pruebas. Se omitió la prueba de navegador que requiere configuración aparte.
- **IMPLEMENTADO Y VERIFICADO.** Las pruebas focalizadas de resumen académico, matriz y plantillas aprobaron 67 casos. La suite de matriz PostgreSQL también pasó al verificar la consistencia de actividades eliminadas lógicamente.
- La suite PostgreSQL necesitó permisos ampliados porque el aislamiento impedía iniciar `initdb`. Utilizó una base temporal sintética.

### Inspección visual Word

- **PENDIENTE.** Microsoft Word y LibreOffice no están disponibles como ejecutables en este entorno. No se afirma inspección visual. La suite valida estructura DOCX, CRC, marcadores y contenido XML.
- No se verificaron visualmente el salto de páginas, la firma ni el ajuste de tablas para 32 y más de 50 estudiantes.

### Prácticas e indicadores

- **IMPLEMENTADO Y VERIFICADO.** El catálogo compartido `assistantGradeItemLabel` ya clasifica el GradeItem reservado «Prácticas». El informe cuenta actividades activas y no eliminadas vinculadas a ese criterio, dentro del esquema vigente de la matrícula. La clasificación heredada se basa en el nombre normalizado porque GradeItem no tiene una columna de tipo. Si no existe el criterio reservado, el conteo queda como no disponible. Esto cuenta actividades evaluativas registradas como prácticas, no certifica que exista un enunciado o solucionario adjunto.
- **IMPLEMENTADO.** El tema y la actividad desarrollada se almacenan en campos separados de cada sesión. Las sesiones creadas antes de agregar `activity` conservan `NULL`; los informes presentan «Sin actividad» en la interfaz cuando corresponde y no insertan ese texto en la base de datos.
- **IMPLEMENTADO Y VERIFICADO.** Los puntajes de prácticas y otros criterios se leen del resumen académico compartido: valores ponderados de cada criterio, total de evaluación y contribución final del auxiliar. La lista DSA presenta cero explícito como cero y mantiene como «Pendiente» los valores que el servicio devuelve nulos.
- **REPORT-4-DEBUG.** Se eliminó una segunda comprobación de completitud sobre filas de `Grade` que anulaba los resultados ya calculados por el módulo académico. Ahora el DSA consume el objeto de resumen devuelto por `getStudentGradeSummary` sin recalcularlo ni cambiar `null` y `0`. La prueba HTTP aislada compara ambas respuestas y verifica el DOCX.
- **REPORT-4-DEBUG.** El control de guardado distingue cambios pendientes, guardado en curso, error reintentable, conflicto y ausencia de cambios. El botón sigue bloqueado durante escritura o conflicto; con cambios válidos permanece disponible aunque otras secciones del informe estén incompletas. Cuando el borrador existe y está al día, el estado informa explícitamente que ya se guardó.
- **IMPLEMENTADO SIN VALIDACIÓN INSTITUCIONAL.** La definición operativa del promedio es la media de presentes por sesión computable marcada para asistencia y con registros. No incluye permisos como presentes. Sesiones sin marcas no se convierten en cero. El checkbox no filtra la cantidad de clases computables. La fórmula requiere aprobación institucional antes de tratarse como política oficial.
- El modelo agregado de sesiones no garantiza conteos completos de marcas si hay matrículas tardías o estudiantes sin registro. En esos casos el promedio describe los registros presentes disponibles, no una cobertura institucional confirmada. Hace falta una definición institucional del denominador y del tratamiento de sesiones incompletas.
- **PARCIAL.** La revisión en pantalla distingue completitud preliminar por documento, pero todavía no comunica claramente secciones de prácticas/solucionarios que deben completarse en Word ni separa de forma consistente documento generado de contenido institucional pendiente. El DOCX válido no implica que esos apartados estén completos.

### Problemas y siguientes pasos

1. Inspeccionar en Word los originales generados con listas de 32 y más de 50 estudiantes en un entorno con Word o LibreOffice.
2. Confirmar institucionalmente la fórmula del promedio y su denominador.
3. Mejorar el estado de revisión para mostrar apartados manuales pendientes y datos no calculables.

No se ejecutaron migraciones remotas, despliegues, commits ni pushes.
