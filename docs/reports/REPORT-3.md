# REPORT-3 · Descarga de rotulados y carta de presentación

## Integración

La sección Revisión del informe semestral incorpora las acciones **Descargar rotulado** y **Descargar carta**. Sus comprobaciones son independientes de la preparación del DSA y del informe final. Los originales siguen en `apps/backend-nest/src/core/reports/templates/` y se cargan con el catálogo, los hashes y el motor de REPORT-2. REPORT-3 actúa sobre copias en memoria.

| Operación | Ruta                                                         |
| --------- | ------------------------------------------------------------ |
| Rotulado  | GET `/api/reports/contexts/:idEnrollment/documents/rotulado` |
| Carta     | GET `/api/reports/contexts/:idEnrollment/documents/carta`    |

Ambas rutas exigen JWT, el permiso `enrollment.get-students-by-enrollment` vigente en Informes y una matrícula activa de auxiliar que pertenezca al usuario. La comprobación de pertenencia se aplica también al acceso con rol SUPERADMIN. El cliente envía `contextKey` y `version` como consulta. El backend compara ambos con la lectura usada para componer el documento. `version=0` representa un contexto en el que todavía no hay borrador.

La respuesta es un `StreamableFile` con MIME DOCX, `Content-Disposition: attachment`, `Content-Length` y `Cache-Control: no-store`. El nombre usa sigla, grupo, período y año saneados. Axios comprueba el MIME y la firma ZIP antes de iniciar la descarga. La URL temporal del navegador se libera después de activar el enlace.

## Fuentes y validación

- **Rotulado.** Usa materia, sigla, grupo, período, año, auxiliar, docente del semestre y la carrera activa asociada de forma inequívoca. La carrera está escrita como valor fijo en el original y se sustituye en las cuatro representaciones XML. Hay dos cuadros visibles. Cuando el texto requiere líneas adicionales, se ajusta la altura de ambos cuadros y se mantiene la separación entre ellos, incluyendo las representaciones DrawingML y VML. El motor devuelve un error de formato ante textos que exceden el espacio de impresión estimado.
- **Carta.** Usa materia, sigla, grupo, semestre, auxiliar, CI y RU del sistema. La fecha obligatoria se guarda con `DateField` como fecha civil ISO y se formatea en español con día de la semana, sin desplazarla por zona horaria. El original aporta «Potosí» y las referencias reglamentarias. Se conserva el espacio de firma manuscrita.
- **Destinatario.** Nombre y cargo con su unidad pueden editarse en el borrador. Si ambos están vacíos, se usa el director activo configurado en la única carrera activa de la asignatura, cuando existe. Si se empieza una sustitución manual, se exigen ambos campos para evitar combinar dos destinatarios. El motor usa un saludo neutro y conserva el párrafo reglamentario. Cuando la carrera de la firma no puede determinarse, la carta deja esa línea vacía. El nombre que venía en la plantilla queda sustituido en la copia.

## Guardado y errores

Al descargar, la interfaz espera un autoguardado en curso y guarda cualquier edición posterior antes de enviar la versión confirmada. Una validación o un conflicto de guardado suspende la descarga. Un cambio de versión en otra pestaña produce un HTTP 409 con `REPORT_DOCUMENT_STALE`. El GET de generación es de lectura y no cambia la versión ni el contenido del borrador.

| Estado    | Comportamiento                                                          |
| --------- | ----------------------------------------------------------------------- |
| 401 / 403 | Sesión o permiso insuficiente, o asignación ajena                       |
| 404       | Contexto inexistente o documento fuera del catálogo de descarga         |
| 409       | Cambió el borrador o la asignación                                      |
| 422       | Datos requeridos pendientes, marcador sin resolver o contenido inválido |
| 503       | Plantilla oficial no disponible                                         |
| 500       | Error inesperado con mensaje público genérico                           |

## Verificación reproducible

```powershell
$env:REPORT_TEST_PG_BIN = Split-Path (Get-Command psql).Source
$env:REPORT3_BROWSER_OUTPUT = Join-Path $env:TEMP ('sigad-report3-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $env:REPORT3_BROWSER_OUTPUT | Out-Null
pnpm --filter aux-system-uatf-backend test --runInBand document-template.service.spec.ts reports-postgres.spec.ts student-grade-summary.spec.ts
pnpm --filter aux-system-uatf-frontend test --maxWorkers=4 useReportDraft EnrollmentDetail reports.service
```

La prueba de Edge usa el componente real de Informes, Axios, las rutas NestJS, JWT firmado y PostgreSQL temporal. Su entrada de pruebas aporta el token sintético y una envoltura MUI para probar escritorio, tableta, móvil y ambos temas. La pantalla de inicio de sesión y el enrutador de Next quedan fuera de esa prueba. El build verifica la integración en la ruta real. Para ejecutar solo las pruebas HTTP, omitir `REPORT3_BROWSER_OUTPUT`.

Microsoft Word abrió ambos archivos descargados por Edge y los renderizó en una página cada uno. Se verificó que la carta incluía la fecha y el destinatario guardados desde la interfaz. La comparación con los originales incluyó también una materia de 99 caracteres, una sigla larga, el grupo 12 y nombres compuestos. Los dos cuadros se mantuvieron separados y completos, con la tipografía original.

## REPORT-4

Quedan por definir el promedio institucional de asistencia y la composición del DSA a partir de sus datos confirmados. Su contrato y su plantilla permanecen disponibles en REPORT-2.
