<a id="inicio"></a>

<div align="center">

# ⚙️ SIGAD UATF · Backend

### API académica, seguridad, auditoría y procesamiento asíncrono

<p>
  <img alt="Tipo" src="https://img.shields.io/badge/Servicio-API%20REST-2563EB?style=for-the-badge" />
  <img alt="Procesos" src="https://img.shields.io/badge/Procesamiento-BullMQ-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
</p>

<p>
  <img alt="NestJS" src="https://img.shields.io/badge/NestJS-11-E0234E?style=flat-square&logo=nestjs&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
  <img alt="BullMQ" src="https://img.shields.io/badge/Redis-BullMQ-DC382D?style=flat-square&logo=redis&logoColor=white" />
</p>

**[🏠 Inicio](../../README.md)** · **[🖥️ Frontend](../materio-dashboard/README.md)** · **[⚡ Worker](#-worker-y-colas)** · **[🧪 Pruebas](#-pruebas-y-calidad)**

</div>

---

> [!NOTE]
> Este backend forma parte de un monorepo PNPM. Se recomienda instalar dependencias y administrar scripts desde la **raíz del proyecto**.

## 🎯 Responsabilidad

La aplicación NestJS concentra las reglas de negocio y los endpoints del sistema, con persistencia en PostgreSQL. Un segundo punto de entrada permite ejecutar trabajos asíncronos a través de un worker BullMQ.

| Dominio | Funcionalidades |
| :--- | :--- |
| 🔐 **Seguridad** | Login, JWT, refresh, sesiones, recuperación, roles y permisos |
| 👥 **Administración** | Usuarios, facultades, carreras, cursos y matrículas |
| 📝 **Calificaciones** | Notas, actividades, criterios, esquemas y ponderaciones |
| 📍 **Asistencia** | Sesiones, marcas, QR, geolocalización y modo combinado |
| 📄 **Informes** | Preparación y generación de documentos académicos |
| 📥 **Operaciones masivas** | Importaciones, seguimiento y procesamiento en lotes |
| 🛡️ **Auditoría** | Evidencia transaccional y API de consulta autorizada |

## 🧰 Tecnologías principales

NestJS 11 · TypeORM 0.3 · PostgreSQL · Passport/JWT · Redis · BullMQ · Jest/Supertest · ExcelJS · Nodemailer · Swagger.

## 🚀 Instalación y ejecución

### Requisitos

- Node.js **24.14.1** recomendado para consistencia con la configuración de automatización existente.
- PNPM **10.33.0**.
- PostgreSQL accesible.
- Redis accesible para funciones que usan colas y limitación distribuida.

Desde la raíz:

```bash
pnpm install
pnpm --filter aux-system-uatf-backend dev
```

La API escucha en el puerto **3001** por defecto, salvo que `PORT` indique otro.

| Recurso | URL local habitual |
| :--- | :--- |
| API REST | `http://localhost:3001/api` |
| Swagger UI | `http://localhost:3001/api` |

### Compilar y ejecutar

```bash
pnpm --filter aux-system-uatf-backend build
pnpm --filter aux-system-uatf-backend prod
```

## ⚙️ Variables de entorno

Crear `apps/backend-nest/.env` usando [`.env.example`](.env.example) como referencia. Las variables se administran **por entorno**, nunca con secretos confirmados en Git.

| Categoría | Variables |
| :--- | :--- |
| Aplicación | `PORT`, `FRONTEND_URL`, `DATABASE_URL` |
| Tokens | `JWT_ACCESS_SECRET`, `JWT_ACCESS_REFRESH` y sus expiraciones |
| Sesiones | `AUTH_SESSION_TTL`, `AUTH_REMEMBERED_SESSION_TTL` |
| Transporte web | `AUTH_TRANSPORT_KEY` |
| Compatibilidad legacy | `AUTH_LEGACY_TRANSPORT_KEY`, `AUTH_LEGACY_TRANSPORT_UNTIL` |
| Redis | `REDIS_HOST`, `REDIS_PORT`, opcionalmente `REDIS_PASSWORD` |
| Importación | `BULK_USER_IMPORT_BATCH_SIZE` y controles de concurrencia |
| QR | `ATTENDANCE_QR_ACTIVE_KID`, `ATTENDANCE_QR_KEYS_JSON` (opcionales) |
| Archivos | Variables privadas de S3 y bucket de avatares |
| Correo | SMTP o proveedor HTTP; claves y remitente |
| Recuperación | `PASSWORD_RECOVERY_HMAC_KEY` y controles de IP confiable |

<details>
<summary><strong>📋 Ejemplo mínimo de conexión local</strong></summary>

```dotenv
PORT=
FRONTEND_URL=
DATABASE_URL=
REDIS_HOST=
REDIS_PORT=
SEED_DEMO_DATA=
```

Es un **ejemplo parcial**. Deben completarse las demás variables obligatorias (por ejemplo, los secretos JWT y `AUTH_TRANSPORT_KEY`) según el `.env.example`.

</details>

<details>
<summary><strong>🔑 Transporte de autenticación entre aplicaciones</strong></summary>

`AUTH_TRANSPORT_KEY` debe ser idéntica a la configurada **en el servidor Next.js**, usando 32 bytes aleatorios codificados en hexadecimal:

```bash
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

No compartirla con el navegador ni exponerla mediante variables `NEXT_PUBLIC_*`.

El backend define una compatibilidad temporal para consumidores legacy mediante una clave separada. El corte máximo documentado en el código es **2026-12-08 00:00 UTC**; confirmar el estado de esa funcionalidad antes de habilitarla.

</details>

## 🗃️ Persistencia y migraciones

El backend utiliza TypeORM y la conexión indicada por `DATABASE_URL`.

Antes de iniciar una versión que incluya GRADE-CONFIG, confirma que la base del entorno tenga aplicadas `GradeConfiguration1796601600000`, `RetireLegacyGradeItems1796601700000` y `AssistantAcademicTools1796601800000`. TypeORM incluye las columnas de los esquemas en la consulta de detalle de matrícula de estudiantes y auxiliares. Si el código llega antes que la migración, el menú «Mis materias» puede cargar y el detalle puede fallar con PostgreSQL `42703`.

Revisa el estado con `migration:show` solo después de confirmar el destino de `DATABASE_URL`. En un clúster local desechable, aplica las migraciones pendientes y comprueba el detalle de una matrícula de cada rol antes de dar la versión por lista.

```bash
# Consultar el estado
pnpm --filter aux-system-uatf-backend migration:show

# Ejecutar migraciones
pnpm --filter aux-system-uatf-backend migration:run

# Revertir (operación potencialmente destructiva)
pnpm --filter aux-system-uatf-backend migration:revert
```

> [!CAUTION]
> **Confirma la base de datos antes de ejecutar migraciones.** El ejecutor de migraciones incorpora comprobaciones de seguridad y aplica transacciones por migración, pero una reversión podría eliminar estructuras o evidencia histórica. Utiliza bases desechables para ensayos de rollback.

## ⚡ Worker y colas

El procesador asíncrono de importaciones usa Redis/BullMQ y se ejecuta por separado de la API.

```bash
# Desarrollo
pnpm --filter aux-system-uatf-backend worker:dev

# Compilación
pnpm --filter aux-system-uatf-backend worker:build

# Ejecución compilada
pnpm --filter aux-system-uatf-backend worker:prod
```

El worker y la API deben apuntar a los servicios del **mismo entorno**. Evita compartir una cola de desarrollo con un entorno institucional.

## 🧪 Pruebas y calidad

```bash
# Suite Jest
pnpm --filter aux-system-uatf-backend test

# Pruebas de extremo a extremo
pnpm --filter aux-system-uatf-backend test:e2e

# Cobertura
pnpm --filter aux-system-uatf-backend test:cov

# Ejecución serial de Jest cuando corresponda
pnpm --filter aux-system-uatf-backend exec jest --runInBand

# Lint y formato
pnpm --filter aux-system-uatf-backend lint
pnpm --filter aux-system-uatf-backend format
```

> [!WARNING]
> Algunas pruebas levantan PostgreSQL temporal y pueden entrar en conflicto cuando comparten recursos en Windows. Ejecuta pruebas destructivas únicamente en entornos aislados y no utilices bases de producción.

<details>
<summary><strong>📜 Referencia de scripts</strong></summary>

| Script | Propósito |
| :--- | :--- |
| `dev` / `debug` | Desarrollo y depuración |
| `build` / `prod` | Compilación y ejecución de API |
| `worker:dev` / `worker:build` / `worker:prod` | Ciclo de vida del worker |
| `test` / `test:watch` / `test:cov` / `test:e2e` | Pruebas |
| `lint` / `lint:fix` | ESLint |
| `format` / `format:fix` | Prettier |
| `migration:generate` / `migration:create` | Crear migraciones |
| `migration:show` / `migration:run` / `migration:revert` | Administrar migraciones |
| `seed` / `seed:own-enrollments` | Utilidades de carga y sincronización; revisar antes de ejecutar |
| `mail:verify` / `mail:test` | Diagnósticos de correo; evitar envíos reales no deseados |

</details>

## 🔐 Seguridad y auditoría

- Autenticar solicitudes mediante los mecanismos definidos en NestJS.
- Aplicar autorización por rol, permiso y ámbito cuando corresponda.
- Mantener los secretos fuera del repositorio, los logs y las respuestas HTTP.
- Usar la misma transacción PostgreSQL para mutaciones críticas y sus eventos de auditoría.
- Mantener el historial combinado de asistencia y las referencias de auditoría de forma coherente.
- No ejecutar pruebas o migraciones destructivas sobre bases compartidas.

## 🐳 Contenedores

El `docker-compose.yml` de la raíz configura PostgreSQL, Redis, API, worker y frontend. Para ejecutar todo el conjunto, consultar el [README principal](../../README.md).

## 📚 Enlaces internos

- [Documentación general](../../README.md)
- [Frontend](../materio-dashboard/README.md)
- [Variables de entorno](.env.example)

---

<div align="center">

**SIGAD UATF** · Backend NestJS

<sub>Servicios académicos, seguridad y procesamiento asíncrono</sub>

<a href="#inicio">↑ Volver al inicio</a>

</div>

## Historial propio de asistencia y contingencia combinada

`GET /api/attendances/student/my/:idEnrollment/history` es una consulta paginada de solo lectura. Reutiliza `enrollment.get-my-enrollment` y comprueba que la matrícula STUDENT pertenezca a la identidad autenticada, incluso para usuarios con permisos administrativos. No utiliza el endpoint de sesiones elegibles ni selecciona arbitrariamente un auxiliar. Incluye sesiones de todos los auxiliares del curso y semestre de la matrícula.

Parámetros: `page` (1 por defecto), `limit` (10 por defecto, máximo 100), `from`/`to` (YYYY-MM-DD), `status` (PRESENT/ABSENT/EXCUSED), `mode` y `method` (MANUAL/GEOLOCATION/QR/GEOLOCATION_QR). Orden estable: fecha, inicio e ID descendentes. Respuesta habitual `{ status, data: [...], meta: { page, limit, total, totalPages } }`.

Se incluyen marcas propias existentes y sesiones académicamente computables sin marca. Una ausencia explícita devuelve `hasRecord: true, status: ABSENT`; una implícita devuelve `hasRecord: false, status: null, isImplicitAbsence: true`. El filtro ABSENT incluye ambos casos sin insertar filas. Sesiones abiertas sin marca no se presentan como ausencias. Las sesiones abiertas con marca conservan `isComputable: false`. Las matrículas históricas propias pueden consultarse aunque estén inactivas; esto no autoriza registro ni edición. La respuesta distingue `mode` y `registrationMethod`; omite observaciones administrativas, actores, tokens, auditoría y evidencia de ubicación.

La contingencia MANUAL dentro de GEOLOCATION_QR reutiliza `POST /api/attendances/sessions/:idSession`, permiso `attendance.save`, propiedad del auxiliar, matrícula activa y motivo obligatorio. Mantiene las reglas existentes OPEN/CLOSED, correcciones auditadas y evidencia protegida. No requiere token ni GPS al auxiliar; no altera la modalidad de sesión ni el flujo combinado del estudiante. No requiere migraciones nuevas.
