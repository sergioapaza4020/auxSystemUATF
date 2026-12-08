# ENROLLMENT-REGRESSION-FIX — Acceso al detalle de materias

## Diagnóstico

La lista vigente de «Mis materias» consulta matrícula, materia y semestre. Al abrir una materia, `GET /api/enrollments/my-enrollments/:idEnrollment` carga también el esquema institucional, sus criterios, tipos y actividades. Ese recorrido es común a estudiantes y auxiliares. En el caso del auxiliar, el servicio consulta además el estado de asistencia de su esquema.

FIX-3 incorporó `attendance_enabled` y `practices_enabled` a la entidad `GradeScheme`. TypeORM incluye ambas columnas al cargar el esquema institucional, incluso si las herramientas se configuran en el esquema del auxiliar. El código y la base deben estar en la misma versión antes de usar la consulta de detalle.

## Entorno

El diagnóstico usa datos sintéticos, PostgreSQL 16 desechable creado en loopback, NestJS local y el build de Next.js. La configuración habitual del backend apunta a un destino externo o indeterminado. Se sustituyó `DATABASE_URL` solo en el proceso de prueba, sin mostrar credenciales ni consultar ese destino. `synchronize` permanece desactivado.

## Compatibilidad y validación

Se revisaron las migraciones de GRADE-CONFIG-1B, FIX-2 y FIX-3. `1796601800000-AssistantAcademicTools.ts` agrega las columnas que espera TypeORM y proporciona valores iniciales compatibles. La prueba de regresión con PostgreSQL comprueba el error anterior a FIX-3, la consulta de ambos roles con un esquema, el acceso a una materia sin esquema y la denegación de una matrícula ajena. Se conserva la prueba de notas y asistencias históricas.

Se documentó en el README del backend el orden de comprobación de migraciones para iniciar la versión. Las relaciones académicas, los permisos y los flujos de GRADE-CONFIG se conservan.

## Reproducción y corrección

| Rol | Primera petición fallida | Antes de FIX-3 | Después de FIX-3 | URL directa | Matrícula ajena |
| --- | --- | --- | --- | --- | --- |
| Estudiante | `GET /api/enrollments/my-enrollments/3` | 500 | 200 | 200 | 404 |
| Auxiliar | `GET /api/enrollments/my-enrollments/1` | 500 | 200 | 200 | 404 |

La regresión se reprodujo en Edge después de abrir la materia desde «Mis materias». La respuesta del backend incluía `status: false`, `statusCode: 500` y el mensaje «No pudimos completar la operación. Inténtalo nuevamente.». La consola de Edge registró el 500. Nest recibió `QueryFailedError` con SQLSTATE `42703` y el mensaje `column <alias>.attendance_enabled does not exist`. El fragmento SQL y la traza de TypeORM quedaron en la evidencia.

Se aplicó exclusivamente en el clúster desechable la migración pendiente `AssistantAcademicTools1796601800000`. Con el mismo código y los mismos datos, ambos primeros GET devolvieron el objeto esperado y Edge mostró la materia, el semestre, el paralelo y el rol. La consola no registró errores al abrir el detalle desde «Mis materias» tras la corrección.

- [Respuestas y consola antes de migrar](evidencias-enrollment-regression/before.json), [SQL y stack trace](evidencias-enrollment-regression/sql-errors.json) y [respuestas posteriores](evidencias-enrollment-regression/after.json).
- Estudiante. [Antes](evidencias-enrollment-regression/before-STUDENT.png) y [después](evidencias-enrollment-regression/after-STUDENT.png).
- Auxiliar. [Antes](evidencias-enrollment-regression/before-ASSISTANT.png) y [después](evidencias-enrollment-regression/after-ASSISTANT.png).

## Verificaciones

| Comprobación | Resultado |
| --- | --- |
| Backend focalizado con PostgreSQL 16 desechable | 40 aprobadas, incluidas migraciones, propiedad de matrículas y esquemas |
| Suite backend | 1.015 aprobadas y 508 omitidas. Los casos optativos de PostgreSQL se ejecutaron por separado en la suite focalizada |
| Frontend focalizado | 30 aprobadas en navegación, detalle, menú y vistas de evaluación. Incluye el cambio rápido y el reintento |
| Suite frontend completa | 1.116 aprobadas y 2 fallos en `AccountSettings.test.tsx`. Las diferencias son el selector `profile-name` y el número de textos «No registrado». Configuración de cuenta estaba fuera del alcance |
| TypeScript, ESLint, builds, Prettier y `git diff --check` | Aprobados en el alcance del cambio |

## Archivos y limitaciones

- `apps/backend-nest/src/database/migrations-audit-postgres.spec.ts` agrega el caso de ambos roles ante una migración faltante y comprueba el acceso una vez aplicada.
- `apps/backend-nest/README.md` documenta la dependencia de migraciones.
- Este informe y `evidencias-enrollment-regression/` conservan las respuestas, las trazas y las capturas sintéticas.

La prueba de Edge obtuvo una sesión real de NestJS con credenciales sintéticas. El navegador recibió el token de esa sesión mediante un puente de prueba para la renovación en HTTP local. Las peticiones de materias y sus respuestas fueron del backend real. Las variantes de esquema nulo, datos históricos y actividades informativas se verificaron con PostgreSQL en la prueba de migraciones. La sesión de Edge cubrió una materia representativa para cada rol y no repitió todo el catálogo de combinaciones.

**Veredicto.** El acceso de ambos roles se recuperó y se verificó en el clúster aislado. El estado de migraciones de la base externa y el acceso de sus usuarios quedan sin verificar. El repositorio quedó en `dev`, sin commits, pushes ni despliegues.
