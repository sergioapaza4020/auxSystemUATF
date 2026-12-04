# REPORT-6 — Validación integral, seguridad y preparación

## REPORT-6-FIX — Cierre de validaciones pendientes

Fecha: 2026-11-29
Rama: `dev`

### Estado inicial y alcance

Al iniciar esta continuación, `REPORT-6.md` no estaba presente en el árbol de trabajo (`rg --files` no lo encontró y `Get-Content` confirmó que no existía). Para no perder las evidencias de la auditoría anterior, esta documentación las reconstruye a partir del registro de la conversación y distingue esos datos de las verificaciones ejecutadas en esta continuación. No se sobrescribió una versión anterior del archivo.

Se preservaron los cambios preexistentes. No se accedió a NeonDB, no se ejecutaron migraciones remotas, no se desplegó y no se hicieron commits ni pushes.

### Evidencia previa conservada

El registro de la auditoría anterior informó:

- Motor DOCX: 27/27 pruebas aprobadas.
- Reports con PostgreSQL aislado y HTTP: 7 aprobadas, 1 omitida.
- Backend y worker compilados; TypeScript y lint del frontend aprobados.
- Pruebas focalizadas de `AttendanceTopicDialog`: 6/6; compatibilidad de asistencia backend: 15/15.
- Los cuatro DOCX se copiaban a `dist` y se verificaban sus marcadores.
- Descargas HTTP previas de rotulado, carta, DSA e informe final.
- Build frontend previamente bloqueado por `EPERM` y `ENOTFOUND fonts.googleapis.com`; inspección de navegador previa limitada a rotulado y carta.

### Suite frontend completa

La suite se ejecutó por cinco lotes secuenciales no solapados para evitar la restricción de renombrado de archivos temporales de Windows. Resultado consolidado: **125/125 archivos y 1.038/1.038 pruebas aprobadas**. No se contó ningún archivo más de una vez. La suite mostró advertencias de React/MUI en algunas pruebas, sin fallos.

### Build frontend y Google Fonts

El build oficial `pnpm --filter aux-system-uatf-frontend build` se completó correctamente en el host, incluyendo compilación, comprobación de tipos, generación estática de 35 páginas y trazas. Se usó Next.js 14.2.35, Node.js 24.14.1 y PNPM 10.33.0. Esto indica que los fallos previos de `EPERM` y resolución de `fonts.googleapis.com` no se reprodujeron fuera del entorno de ejecución restringido; no se cambió la configuración de fuente ni `next.config.mjs` para sortearlos.

### Suite backend completa

La suite oficial se ejecutó en secuencia con PostgreSQL efímero local habilitado para las pruebas de integración. La variable de conexión general se fijó a `127.0.0.1:1`, un puerto cerrado, para impedir una conexión accidental a la URL de Neon presente en el archivo de entorno. Cada suite PostgreSQL creó sus propias bases temporales.

Resultado: **130 suites aprobadas, 1 omitida; 1.428 pruebas aprobadas, 3 omitidas (1.431 total)**. La suite cubrió el test de Reports con navegador cuando la variable de salida estaba habilitada. Los mensajes de errores de base de datos en logs corresponden a casos sintéticos que prueban el manejo de errores.

### Correcciones a verificaciones reproducibles

- Las pruebas históricas de migraciones de asistencia esperaban cantidades fijas (20 y 22); ahora comparan con la lista de migraciones aplicable al escenario, para que nuevas migraciones legítimas no rompan los conteos.
- Una aserción de geolocalización esperaba texto antiguo; se actualizó al mensaje actual emitido por el servicio.
- La auditoría OOXML detectó un nombre de constraint distinto entre entidad y migración de `email_change_requests`; la entidad ahora declara el nombre persistido explícitamente.
- La auditoría de rollback ahora comprueba que `revertReviewedMigration` bloquee `AddAttendanceSessionActivity1796227200000` y preserve la columna `activity`. Su método `down` la elimina; por eso no se autoriza ni se ejecuta ese rollback.
- La auditoría de esquema mostró que `academic_report_drafts.version` tiene `DEFAULT 1` en la migración inicial; el `@VersionColumn` ahora declara el mismo default. No se agregó una migración ni se alteraron datos.

Las cinco suites PostgreSQL focalizadas (auditoría de migraciones, sesiones múltiples, combinadas, QR y geolocalización) aprobaron **200/200 pruebas**; la suite de migraciones, tras ajustar la comprobación segura de rollback, aprobó **3/3**.

### Navegador y descargas

La prueba Edge con contexto sintético, API Reports real y PostgreSQL local se amplió a los cuatro documentos: rotulado, carta, DSA e informe final. La última ejecución focalizada aprobó **8/8 pruebas**. La verificación incluyó borrador persistido, descargas DOCX, acceso no autorizado, tamaños 1366/768/375 px, modos claro/oscuro y navegación por teclado. Utilizó token sintético autenticado; **no fue una prueba de interacción de inicio de sesión real**.

### Builds, formato y lint

- Frontend: build aprobado; lint aprobado sin avisos ESLint; `tsc --noEmit` aprobado.
- Backend: `pnpm build`, `pnpm worker:build`, `pnpm lint` y `pnpm format` aprobados.
- Frontend: `pnpm format` aprobado después de aplicar formato Prettier a `AssistantGradeSchemeDialog.tsx` y `AssistantGradeSchemeForm.tsx`; solo se normalizó el formato, sin cambiar lógica.
- Assets DOCX en `dist`: verificados — rotulado 28 marcadores, carta 11, DSA 12 e informe final 42.
- `git diff --check`: sin errores.

### Word, Docker y rendimiento

- Docker no está instalado o disponible en este entorno. Se revisaron estáticamente los Dockerfiles y Compose; no se construyeron imágenes ni se verificó el runtime Docker.
- Microsoft Word y LibreOffice no están disponibles. La integridad OOXML se probó estructuralmente mediante las suites y descargas; esto **no equivale a inspección visual**. La inspección visual de los cuatro DOCX continúa pendiente.
- Existe una prueba estructural del generador para 100 estudiantes, 12 prácticas y 40 sesiones. No se midieron por separado consultas, mapeo, construcción DOCX, memoria o tamaño por escenario; las métricas de rendimiento quedan pendientes.

### Permisos y reglas académicas

Las verificaciones de acceso existentes y el caso de acceso indebido de navegador aprobaron. No se completó una matriz exhaustiva por cada rol AUXILIAR, ESTUDIANTE, DIRECTOR, DECANO y SUPERADMIN para cada operación de Reports. La regla institucional para permisos y promedio de asistencia sigue pendiente de confirmación; no se cambió el cálculo académico ni se supuso que un permiso cuenta como presencia.

### Archivos modificados en esta continuación

- `apps/backend-nest/src/database/migrations-audit-postgres.spec.ts`
- `apps/backend-nest/src/entities/email-change-requests/email-change-request.entity.ts`
- `apps/backend-nest/src/entities/reports/academic-report-draft.entity.ts`
- `apps/backend-nest/src/services/attendances/attendance-combined-postgres.spec.ts`
- `apps/backend-nest/src/services/attendances/attendance-geolocation-postgres.spec.ts`
- `apps/backend-nest/src/services/attendances/attendance-qr-postgres.spec.ts`
- `apps/materio-dashboard/src/views/admin/enrollments/AssistantGradeSchemeDialog.tsx` (formato)
- `apps/materio-dashboard/src/views/assistant/grade-schemes/AssistantGradeSchemeForm.tsx` (formato)

También se conservan los cambios de la implementación y pruebas REPORT existentes, incluidos el harness Edge ampliado y sus fixtures; no se revirtieron cambios del usuario.

### Pendientes y veredicto

Pendiente: inspección visual de los cuatro DOCX en Word/compatible; construcción y prueba de imágenes Docker; mediciones de rendimiento separadas por etapa; matriz completa de roles; definición institucional de reglas de asistencia. La suite completa de backend tuvo 1 suite y 3 pruebas omitidas, no fallidas.

**Veredicto: VALIDACIÓN INCOMPLETA.** Builds, suites disponibles, descargas HTTP y validación estructural aprobaron. No se declara listo para despliegue mientras falten las verificaciones visuales, Docker, rendimiento y decisiones institucionales descritas.
