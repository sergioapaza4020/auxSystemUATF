<a id="inicio"></a>

<div align="center">

# 🖥️ SIGAD UATF · Frontend

### Interfaz académica con Next.js y Materio

<p>
  <img alt="Interfaz" src="https://img.shields.io/badge/Interfaz-Materio%20Dashboard-7C3AED?style=for-the-badge" />
  <img alt="UI" src="https://img.shields.io/badge/UI-Material%20UI%205-007FFF?style=for-the-badge&logo=mui&logoColor=white" />
</p>

<p>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=nextdotjs&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18-149ECA?style=flat-square&logo=react&logoColor=white" />
  <img alt="MUI" src="https://img.shields.io/badge/MUI-v5-007FFF?style=flat-square&logo=mui&logoColor=white" />
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-Tests-6E9F18?style=flat-square&logo=vitest&logoColor=white" />
</p>

**[🏠 Inicio](../../README.md)** · **[⚙️ Backend](../backend-nest/README.md)** · **[🚀 Inicio rápido](#-inicio-rápido)** · **[🧪 Pruebas](#-pruebas-y-calidad)**

</div>

---

> [!NOTE]
> La aplicación utiliza **Next.js 14, React 18 y MUI v5**. Mantén los componentes nuevos compatibles con la estructura y las convenciones de la plantilla Materio existente.

## ✨ Áreas de la aplicación

| Área | Descripción |
| :--- | :--- |
| 🔐 **Acceso** | Login, cierre de sesión, «Recuérdame» y recuperación de contraseña |
| 📚 **Materias** | Navegación académica según usuario y asignaciones |
| 📝 **Calificaciones** | Prácticas, notas, actividades y ponderaciones |
| 📍 **Asistencia** | Sesiones, QR, geolocalización y registros manuales |
| 📄 **Informes** | Preparación y descarga de documentos académicos |
| ⚙️ **Administración** | Usuarios, relaciones académicas, roles y permisos |
| 🛡️ **Auditoría** | Consulta administrativa de eventos, filtros, paginación y detalles |

El acceso a cada área depende de los permisos aplicados por el backend.

## 🧰 Stack

Next.js 14 · React 18 · TypeScript · Material UI 5 · Materio · Emotion · Axios · MUI X Date Pickers · Day.js · ApexCharts · Vitest.

## 🚀 Inicio rápido

### Requisitos

- Node.js **24.14.1** recomendado.
- PNPM **10.33.0**.
- Backend SIGAD UATF accesible.

Desde la raíz del monorepo:

```bash
pnpm install
pnpm --filter aux-system-uatf-frontend dev
```

Abrir **http://localhost:3000**.

Para compilar y arrancar la aplicación compilada:

```bash
pnpm --filter aux-system-uatf-frontend build
pnpm --filter aux-system-uatf-frontend start
```

## ⚙️ Configuración

Crear `apps/materio-dashboard/.env.local` a partir de [`.env.example`](.env.example).

| Variable | Uso |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Origen del backend usado por el cliente; el código incorpora `/api` |
| `AUTH_PUBLIC_ORIGIN` | Origen público del navegador para la autenticación |
| `AUTH_API_ORIGIN` | Origen del servicio NestJS para el servidor Next.js |
| `AUTH_TRANSPORT_KEY` | Clave privada entre servidores Next.js y NestJS |
| `NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN` | Origen HTTPS público para recepción de asistencia QR |
| `PASSWORD_RECOVERY_CLIENT_IP_HEADER` | Encabezado opcional de IP proporcionado por proxy confiable |
| `BASEPATH` y `NEXT_PUBLIC_*` adicionales | Configuración visual y enlaces según el entorno |

<details>
<summary><strong>📋 Ejemplo local de orígenes</strong></summary>

```dotenv
NEXT_PUBLIC_API_URL=
AUTH_PUBLIC_ORIGIN=
AUTH_API_ORIGIN=
AUTH_TRANSPORT_KEY=
```

Es un ejemplo parcial: completa el resto de variables necesarias según `.env.example`. La misma clave `AUTH_TRANSPORT_KEY` debe configurarse en el servidor NestJS.

</details>

## 🔒 Transporte de autenticación

El navegador utiliza los handlers de Next.js:

```text
/api/auth/login
/api/auth/refresh
/api/auth/logout
```

Next.js valida origen y CSRF según el flujo implementado, y se comunica con NestJS mediante una credencial de transporte privada. El refresh token del flujo web se mantiene en una cookie **HttpOnly**.

```text
Navegador ──► Next.js /api/auth/* ──► NestJS
                 │
                 └── Cookie HttpOnly para refresh
```

### Clave de transporte

Generar 32 bytes aleatorios en hexadecimal:

```bash
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

- `AUTH_TRANSPORT_KEY` debe coincidir en **ambos servidores**.
- Nunca usar el prefijo `NEXT_PUBLIC_` para esta clave.
- No registrarla en logs, trazas ni documentación.
- En producción, utilizar HTTPS y una configuración confiable de Host y proxy.
- Coordinar cambios o rotaciones de clave en ambos servicios.

<details>
<summary><strong>🕒 Compatibilidad de autenticación anterior</strong></summary>

El backend incluye una compatibilidad temporal para consumidores legacy con una credencial independiente (`AUTH_LEGACY_TRANSPORT_KEY`). La implementación documenta un límite máximo del **8 de diciembre de 2026 a las 00:00 UTC**, reducible mediante `AUTH_LEGACY_TRANSPORT_UNTIL`.

Esta compatibilidad no debe habilitarse sin una necesidad aprobada. El mecanismo de migración de cookies históricas y la separación de refresh tokens deben seguir las reglas implementadas en los servidores.

**Importante:** HttpOnly impide la lectura de la cookie por scripts de la página; no elimina todos los riesgos de una credencial de portador.

</details>

## 🎨 Convenciones de interfaz

- Reutilizar componentes MUI v5 y Materio existentes.
- Mantener consistencia en tablas, paginación, diálogos y selectores.
- Utilizar los calendarios compartidos donde estén disponibles.
- Proporcionar estados de carga, vacío, éxito y error.
- Verificar visualización en escritorio, tablet y móvil.
- Respetar los modos claro y oscuro.
- Tratar la ocultación de botones y menús como UX: **la autorización real pertenece al backend**.

## 🧪 Pruebas y calidad

```bash
# Vitest
pnpm --filter aux-system-uatf-frontend test

# Modo observación
pnpm --filter aux-system-uatf-frontend test:watch

# Cobertura
pnpm --filter aux-system-uatf-frontend test:coverage

# Calidad
pnpm --filter aux-system-uatf-frontend lint
pnpm --filter aux-system-uatf-frontend format
pnpm --filter aux-system-uatf-frontend build
```

<details>
<summary><strong>📜 Scripts de frontend</strong></summary>

| Script | Propósito |
| :--- | :--- |
| `dev` | Arrancar servidor de desarrollo |
| `build` | Compilar aplicación |
| `start` | Ejecutar compilación de producción |
| `lint` / `lint:fix` | Revisar/corregir ESLint |
| `format` / `format:fix` | Revisar/corregir Prettier |
| `build:icons` | Generar estilos de iconos |
| `test` / `test:watch` | Ejecutar Vitest |
| `test:ci` / `test:coverage` | Ejecutar pruebas con cobertura |

El script `postinstall` del frontend genera iconos automáticamente.

</details>

## 🐳 Docker

El servicio `frontend` está definido en el `docker-compose.yml` raíz y expone el puerto **3000**. Revisa los orígenes de la API y las variables `NEXT_PUBLIC_*` **antes de construir** la imagen para otro entorno.

```bash
docker compose up --build
```

> [!WARNING]
> Las variables `NEXT_PUBLIC_*` pueden terminar en el bundle del navegador. No colocar contraseñas, secretos JWT ni claves de transporte en ellas.

## 📚 Enlaces internos

- [Documentación general](../../README.md)
- [Backend](../backend-nest/README.md)
- [Variables de entorno](.env.example)

---

<div align="center">

**SIGAD UATF** · Frontend Next.js

<sub>Interfaz académica y administrativa</sub>

<a href="#inicio">↑ Volver al inicio</a>

</div>

## Mis asistencias del estudiante

Acceso: Mis materias → seleccionar materia → Mis asistencias, dentro de `/dashboard/enrollments/:idEnrollment` (`#enrollment-attendance-history`). `StudentAttendanceHistory` reutiliza el cliente Axios, `useDataTable`, paginación y MUI. Ofrece filtros remotos por fecha, estado, modalidad de sesión y método, restablecimiento, reintento y detalle de solo lectura. Presenta tabla en escritorio y tarjetas en móvil. No muestra controles de modificación.

El historial distingue ausencia explícita de una sesión computable sin marca, y modalidad COMB de método MANUAL. Usa `GET /attendances/student/my/:idEnrollment/history`, nunca el listado de sesiones elegibles. Se actualiza tras el registro del estudiante y permite refresco manual. Cancela solicitudes obsoletas al cambiar de consulta o desmontar. No muestra coordenadas, motivos reservados ni auditoría. Es coherente con la consulta de estado del apartado 4.5.6 del manual, sin modificar el manual externo.

En la planilla combinada del auxiliar, Registrar manualmente/Corregir registro manual abre el diálogo de contingencia existente. Exige motivo y confirmación; conserva los bloqueos y permisos existentes.

La fixture `test/attendance-history-browser` utiliza el componente real con una API sintética aislada para revisión visual local (parámetros `dark=1`, `scenario=empty` y `scenario=error`). No utiliza producción. La comprobación visual mediante el navegador conectado quedó pendiente por falta de acceso de ese navegador al servidor local.
