 <a id="inicio"></a>

<div align="center">

# 🎓 SIGAD UATF

### Sistema de Gestión Académica de Auxiliares de Docencia

**Universidad Autónoma Tomás Frías · Ingeniería de Sistemas**

<p>
  <img alt="Arquitectura" src="https://img.shields.io/badge/Arquitectura-Monorepo-6366F1?style=for-the-badge" />
  <img alt="Backend" src="https://img.shields.io/badge/Backend-NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" />
  <img alt="Frontend" src="https://img.shields.io/badge/Frontend-Next.js-111827?style=for-the-badge&logo=nextdotjs&logoColor=white" />
</p>

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-24.14.1-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img alt="PNPM" src="https://img.shields.io/badge/PNPM-10.33.0-F69220?style=flat-square&logo=pnpm&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Turborepo" src="https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=flat-square&logo=turborepo&logoColor=white" />
</p>

**Un entorno centralizado para administrar materias, calificaciones, asistencia, informes y trazabilidad académica.**

[✨ Funcionalidades](#-funcionalidades) · [🧰 Tecnologías](#-tecnologías) · [🚀 Inicio rápido](#-inicio-rápido) · [🐳 Docker](#-docker-compose) · [☁️ Despliegue](#️-despliegue) · [📚 Documentación](#-documentación)

</div>

---

## ✨ Funcionalidades

SIGAD UATF centraliza procesos académicos y administrativos relacionados con la gestión de auxiliares de docencia, proporcionando funcionalidades de acuerdo con los roles y permisos asignados a cada usuario.

| Área | Capacidades |
| :--- | :--- |
| 👥 **Administración** | Gestión de usuarios, roles, permisos, facultades, carreras, materias, semestres y matrículas. |
| 📝 **Calificaciones** | Prácticas, notas, criterios de evaluación, ponderaciones y gestión individual o masiva. |
| 📍 **Asistencia** | Sesiones y registros de asistencia manuales, por QR, geolocalización y modo combinado. |
| 📊 **Informes** | Preparación, generación y descarga de informes académicos. |
| 📥 **Importaciones** | Procesamiento de datos administrativos y académicos, incluidos trabajos asíncronos. |
| 🛡️ **Auditoría** | Registro transaccional de cambios y consulta autorizada del historial. |
| 🔐 **Seguridad** | Autenticación JWT, sesiones, opción «Recuérdame» y controles de acceso. |

La disponibilidad de cada funcionalidad depende de los permisos y del ámbito académico correspondiente.

## 🧰 Tecnologías

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | Next.js 14 · React 18 · MUI v5 · Materio · Axios |
| **Backend** | NestJS 11 · TypeORM · PostgreSQL |
| **Procesamiento asíncrono** | Redis · BullMQ · Worker NestJS |
| **Monorepositorio** | PNPM Workspaces · Turborepo · TypeScript |
| **Calidad** | Jest · Vitest · ESLint · Prettier |
| **Contenedores** | Docker · Docker Compose |
| **CI/CD** | GitHub Actions · GitLab CI/CD · Semantic Release |
| **Infraestructura remota** | Vercel · Render · Neon PostgreSQL · Redis |

## 🏗️ Arquitectura

El proyecto utiliza un monorepositorio que reúne las aplicaciones principales, los paquetes compartidos y las herramientas de desarrollo.

```text
auxSystemUATF/
├── apps/
│   ├── backend-nest/           # API REST y worker
│   └── materio-dashboard/      # Interfaz web
├── packages/
│   ├── grade-calculations/     # Cálculos académicos compartidos
│   └── password-policy/       # Política de contraseñas compartida
├── tools/
│   └── test-data/              # Generación de datos sintéticos
├── docs/
│   └── deployment.md          # Guía de despliegue
├── .github/
│   └── workflows/             # GitHub Actions
├── .gitlab-ci.yml             # GitLab CI/CD
├── docker-compose.yml         # Infraestructura local
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── turbo.json
```

### Arquitectura de servicios

```text
                       ┌──────────────────┐
                       │     Navegador    │
                       └─────────┬────────┘
                                 │
                                 ▼
                       ┌──────────────────┐
                       │ Next.js Frontend │
                       │    Puerto 3000   │
                       └─────────┬────────┘
                                 │ HTTP/HTTPS
                                 ▼
                       ┌──────────────────┐
                       │   NestJS Backend │
                       │    Puerto 3001   │
                       └──────┬──────┬────┘
                              │      │
                   ┌──────────┘      └───────────┐
                   ▼                             ▼
           ┌──────────────┐              ┌──────────────┐
           │  PostgreSQL  │              │    Redis     │
           │ Datos del    │              │ Colas y      │
           │ sistema      │              │ coordinación │
           └──────────────┘              └──────┬───────┘
                                                │
                                                ▼
                                         ┌──────────────┐
                                         │    Worker    │
                                         │ Importaciones│
                                         │ masivas      │
                                         └──────┬───────┘
                                                │
                                                ▼
                                         PostgreSQL
```

La API y el worker utilizan la base de datos y Redis correspondientes al mismo entorno.

Los paquetes de `packages/` comparten lógica entre aplicaciones. Las dependencias se instalan desde la **raíz del monorepositorio**.

| ⚙️ Backend | 🎨 Frontend |
| :--- | :--- |
| NestJS, TypeORM, autenticación, autorización, auditoría y procesamiento asíncrono. | Next.js, Materio, vistas académicas y administración según roles. |
| [Explorar backend](apps/backend-nest/README.md) | [Explorar frontend](apps/materio-dashboard/README.md) |

---

## 🚀 Inicio rápido

### 1. Requisitos

| Herramienta | Recomendación |
| :--- | :--- |
| Git | Versión actual compatible |
| Node.js | **24.14.1** |
| PNPM | **10.33.0** |
| PostgreSQL | Instancia local o accesible desde el entorno |
| Redis | Necesario para colas y controles distribuidos |
| Docker Compose | Opcional para ejecutar servicios mediante contenedores |

> [!NOTE]
> Aunque el `package.json` declara `node >=18`, se recomienda Node.js 24.14.1 para mantener consistencia con el entorno de desarrollo y los pipelines del proyecto.

### 2. Clonar e instalar

El código fuente está disponible en **GitHub** y **GitLab**.

GitHub es el repositorio principal. GitLab recibe las ramas configuradas mediante un proceso de sincronización automatizado.

**Opción A — Clonar desde GitHub**

```shell
git clone https://github.com/sergioapaza4020/auxSystemUATF.git
```

**Opción B — Clonar desde GitLab**

```shell
git clone https://gitlab.com/Zergio23/auxsystemuatf.git auxSystemUATF
```

Una vez clonado el repositorio:

```shell
cd auxSystemUATF
pnpm install --frozen-lockfile
```

El proyecto utiliza PNPM Workspaces y Turborepo. No es necesario instalar las dependencias de cada aplicación por separado.

### 3. Configurar el entorno

Crear los archivos locales de configuración tomando como referencia los ejemplos versionados:

```text
apps/backend-nest/.env.example          → apps/backend-nest/.env
apps/materio-dashboard/.env.example     → apps/materio-dashboard/.env
```

Los archivos contienen las variables disponibles para cada aplicación.

Como mínimo, revisar:

- `DATABASE_URL`: conexión PostgreSQL.
- `REDIS_HOST` y `REDIS_PORT`: conexión Redis.
- `PORT` y `FRONTEND_URL`: configuración de la API.
- `JWT_ACCESS_SECRET` y `JWT_ACCESS_REFRESH`: secretos de autenticación.
- `AUTH_SESSION_TTL` y `AUTH_REMEMBERED_SESSION_TTL`: duración de sesiones.
- `AUTH_TRANSPORT_KEY`: clave compartida entre los servidores Next.js y NestJS.
- `AUTH_PUBLIC_ORIGIN` y `AUTH_API_ORIGIN`: orígenes de autenticación.
- `NEXT_PUBLIC_API_URL`: origen público de la API utilizado por el navegador.

La variable privada `AUTH_TRANSPORT_KEY` debe tener el mismo valor en ambos servicios y **nunca** utilizar el prefijo `NEXT_PUBLIC_`.

Para generar una clave de transporte de 32 bytes en hexadecimal:

```shell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Generar los demás secretos mediante mecanismos criptográficamente seguros y conservarlos únicamente en el entorno correspondiente.

> [!IMPORTANT]
> No todas las variables son necesarias para todas las funcionalidades. Las configuraciones de correo, almacenamiento, QR y servicios externos deben completarse cuando se habiliten sus funciones.
>
> Consulta la [guía de despliegue](docs/deployment.md) para conocer la distribución de variables por servicio.

### 4. Preparar la base de datos local

Antes de iniciar las aplicaciones por primera vez, asegúrate de que PostgreSQL y Redis estén disponibles. Si los ejecutas con Docker Compose, levanta solo esos dos servicios desde la raíz del repositorio:

```shell
docker compose up -d postgres redis
docker compose ps
```

Verifica que `DATABASE_URL`, en `apps/backend-nest/.env`, apunte a tu base de datos **local o de pruebas aislada**. No uses la base de producción de Neon para este inicio rápido.

#### Aplicar las migraciones

El backend no crea ni actualiza el esquema automáticamente al arrancar. Desde la raíz del repositorio, consulta el estado de las migraciones, aplica las pendientes y comprueba que no quede ninguna por ejecutar:

```shell
pnpm --filter aux-system-uatf-backend migration:show
pnpm --filter aux-system-uatf-backend migration:run
pnpm --filter aux-system-uatf-backend migration:show
```

Si alguna migración falla, revisa el error antes de continuar. No ejecutes el seed hasta que todas las migraciones estén aplicadas.

#### Cargar los datos iniciales (seed)

Para cargar los catálogos, roles, permisos y demás datos base, ejecuta:

```shell
pnpm --filter aux-system-uatf-backend seed
```

Si además quieres cargar **usuarios y matrículas de demostración** para explorar el sistema, configura estos valores en `apps/backend-nest/.env` **antes de ejecutar el mismo comando**:

```dotenv
NODE_ENV=development
SEED_DEMO_DATA=true
```

Los datos demo solo se habilitan con `SEED_DEMO_DATA=true` en un entorno `development` o `test`. Si solo necesitas los datos base, deja `SEED_DEMO_DATA=false`. No actives los datos demo en producción.

Una vez preparado el entorno, continúa con el paso **5. Iniciar las aplicaciones**. Para detalles sobre migraciones y seeders, consulta el [README del backend](apps/backend-nest/README.md).

### 5. Iniciar las aplicaciones

Primero, verificar que PostgreSQL y Redis estén disponibles.

Para ejecutar las tareas de desarrollo del monorepositorio:

```shell
pnpm dev
```

Direcciones locales habituales:

| Servicio | Dirección |
| :--- | :--- |
| Frontend | http://localhost:3000 |
| API REST | http://localhost:3001/api |
| Swagger UI | http://localhost:3001/api |

En la configuración documentada, Swagger comparte la ruta base `/api` con el prefijo de la API.

**Ejecución independiente**

Los siguientes comandos permiten iniciar cada proceso por separado, en terminales distintas:

```shell
# Backend
pnpm --filter aux-system-uatf-backend dev

# Frontend
pnpm --filter aux-system-uatf-frontend dev

# Worker de importaciones
pnpm --filter aux-system-uatf-backend worker:dev
```

> [!IMPORTANT]
> `pnpm dev` ejecuta las tareas configuradas en Turborepo, pero no debe asumirse que inicia automáticamente el worker. Para utilizar importaciones masivas, comprobar que exista un proceso worker activo y conectado al mismo Redis que la API.

---

## 🐳 Docker Compose

Docker Compose permite ejecutar un entorno local con los servicios principales del sistema.

### Servicios incluidos

| Servicio | Propósito | Puerto habitual |
| :--- | :--- | :--- |
| `frontend` | Interfaz Next.js | 3000 |
| `backend` | API NestJS | 3001 |
| `postgres` | Base de datos local | 5432 |
| `redis` | Colas y coordinación | 6379 |
| `worker` | Trabajos asíncronos e importaciones | Sin puerto público |

La API y el worker utilizan la misma imagen del backend, pero ejecutan procesos diferentes.

### Preparación

Antes de iniciar los contenedores:

1. Instalar Docker con soporte para Docker Compose.
2. Preparar `apps/backend-nest/.env` utilizando su plantilla.
3. Verificar los valores de autenticación y las variables requeridas por las aplicaciones.
4. Revisar el origen público de la API utilizado durante la compilación del frontend.
5. Confirmar que las variables privadas que necesita Next.js estén disponibles para su proceso.

> [!IMPORTANT]
> El `docker-compose.yml` actual proporciona las conexiones locales de PostgreSQL y Redis, pero la configuración del frontend debe revisarse si utiliza autenticación mediante `AUTH_TRANSPORT_KEY`, `AUTH_API_ORIGIN` y `AUTH_PUBLIC_ORIGIN`. Estas variables deben suministrarse de forma segura al proceso Next.js; no deben convertirse en variables públicas ni incorporarse como secretos a la imagen.

### Iniciar el entorno

Desde la raíz del repositorio:

```shell
docker compose config -q
docker compose up --build -d
```

### Verificar contenedores

```shell
docker compose ps
```

### Consultar los registros

```shell
docker compose logs -f
```

Consultar registros específicos:

```shell
docker compose logs -f backend worker
```

### Detener el entorno

```shell
docker compose down
```

Este comando detiene y elimina los contenedores de Compose sin eliminar normalmente los volúmenes nombrados.

> [!WARNING]
> `docker compose down -v` elimina también los volúmenes administrados por Compose. No utilizarlo si necesitas conservar los datos locales de PostgreSQL o Redis.

### Persistencia y conexiones

El Compose utiliza los volúmenes:

```text
postgres_data
redis_data
```

Las conexiones entre contenedores se realizan mediante los nombres de servicio:

```text
postgres:5432
redis:6379
```

No se utiliza `localhost` para conectar un contenedor con otro.

El backend y el worker reciben desde Compose una conexión PostgreSQL local:

```text
postgresql://postgres:postgres@postgres:5432/aux_system_db
```

Esta configuración está destinada exclusivamente al entorno local y utiliza credenciales de ejemplo que deben mantenerse fuera de entornos públicos.

### Base de datos local y remota

| Entorno | Base de datos | Uso |
| :--- | :--- | :--- |
| Desarrollo local | PostgreSQL en Docker | Desarrollo y pruebas aisladas |
| Pruebas controladas | PostgreSQL aislado o rama de desarrollo de Neon | Validación funcional |
| Despliegue | PostgreSQL administrado en Neon | Datos del entorno publicado |

El Compose principal utiliza PostgreSQL local, aunque exista una URL de Neon en un archivo `.env`, porque sus variables `environment` sobrescriben las correspondientes de `env_file`.

No es necesario eliminar PostgreSQL del Compose por utilizar Neon para el despliegue.

> [!CAUTION]
> Las pruebas masivas y destructivas deben ejecutarse únicamente contra bases de datos aisladas. No utilizar la base de producción de Neon para pruebas de carga o reinicios de información.

---

## 🧪 Herramientas y generación de datos de prueba

El proyecto incluye un generador de **10.000 usuarios sintéticos** por defecto, destinado a pruebas funcionales, importaciones masivas y evaluaciones de rendimiento.

Utiliza:

- TypeScript y `tsx`.
- `@faker-js/faker` con configuración regional española.
- ExcelJS para generar libros Excel.
- API nativa de Node.js para generar CSV.

### 📂 Estructura

```text
tools/
└── test-data/
    ├── generate-users.ts
    ├── generate-users.test.ts
    └── output/                 # Archivos generados
```

El directorio `output/` está excluido del control de versiones.

### 🚀 Instalación y ejecución

Desde la raíz del monorepositorio:

```powershell
pnpm install --frozen-lockfile
pnpm generate:users
```

Para personalizar la cantidad de usuarios y la semilla:

```powershell
pnpm generate:users --total 1000 --seed 2026
```

Para ejecutar las pruebas del generador:

```powershell
pnpm test:generate:users
```

Los parámetros `--total` y `--seed` son independientes y opcionales.

| Parámetro | Valor predeterminado | Descripción |
| :--- | ---: | :--- |
| `--total` | 10000 | Cantidad de usuarios sintéticos |
| `--seed` | 2026 | Semilla de generación |

`--total` acepta enteros positivos y `--seed` enteros desde cero. Ambos tienen un límite máximo de `4294967295` según la validación documentada del generador.

La misma semilla, cantidad y versiones de dependencias permiten reproducir los archivos generados.

### 📦 Archivos generados

| Archivo | Registros por defecto | Propósito |
| :--- | ---: | :--- |
| `master-users.csv` | 10.000 | Dataset maestro |
| `users-100.xlsx` | 100 | Pruebas pequeñas |
| `users-1000.xlsx` | 1.000 | Pruebas intermedias |
| `users-5000.xlsx` | 5.000 | Pruebas masivas |
| `users-10000.xlsx` | 10.000 | Pruebas de volumen completo |

Todos los archivos se guardan en:

```text
tools/test-data/output/
```

Los Excel contienen los primeros registros del dataset maestro.

Si se solicita una cantidad menor que alguno de los tamaños configurados, se omite ese archivo. Por ejemplo, para 1.000 usuarios se generan el CSV maestro y los Excel de 100 y 1.000.

Los archivos de ejecuciones anteriores pueden permanecer en el directorio si no se sobrescriben con una nueva generación.

### 📋 Estructura de los Excel

| Nombres | Apellidos | CI | RU | Email |
| :--- | :--- | :--- | :--- | :--- |
| Nombre sintético | Apellidos sintéticos | 900000001 | 99000001 | student000001@example.test |

Los archivos Excel contienen:

- Una hoja denominada `Usuarios`.
- Encabezados en negrita.
- Primera fila congelada.
- Anchos de columna ajustados.
- CI y RU almacenados como texto.
- Columnas compatibles con el contrato de importación de usuarios.

### 🗂️ Dataset maestro

`master-users.csv` utiliza UTF-8 con BOM y contiene las siguientes columnas:

```text
index,name,lastname,ci,ru,email,test_group
```

El campo `test_group` clasifica los usuarios en cinco grupos para futuras pruebas de asignación académica.

| Grupo | Usuarios por defecto |
| :---: | ---: |
| A | 2.000 |
| B | 2.000 |
| C | 2.000 |
| D | 2.000 |
| E | 2.000 |
| **Total** | **10.000** |

Cuando el total no sea divisible entre cinco, la distribución mantiene grupos equilibrados, asignando los registros adicionales a los primeros grupos.

Los grupos no se incluyen en los Excel de importación.

### ⚙️ Personalización y validaciones

El generador:

- Crea uno o dos nombres, con aproximadamente un 35 % de usuarios con segundo nombre.
- Genera dos apellidos diferentes.
- Construye CI, RU y correos mediante secuencias deterministas.
- Verifica cantidades y campos obligatorios.
- Valida la unicidad de los identificadores y correos.
- Comprueba la distribución de grupos.
- Valida los tamaños solicitados y las restricciones de los archivos.

Los tamaños de Excel predeterminados pueden modificarse mediante `EXCEL_SIZES` en el script.

El generador contempla el límite de 5 MiB de la importación de usuarios. Ante errores, informa el motivo y finaliza con un código distinto de cero.

### 🛡️ Seguridad y buenas prácticas

> [!WARNING]
> **Uso exclusivo en desarrollo y pruebas.**
>
> - Los registros son sintéticos y no representan usuarios institucionales reales.
> - Los correos utilizan el dominio reservado `example.test`.
> - No utilizar una base de datos de producción para importar datasets masivos.
> - Mantener los archivos generados fuera de Git.
> - No interpretar pruebas de rendimiento locales como métricas de producción.

---

## ☁️ Despliegue

El despliegue del sistema separa los servicios de aplicación de la persistencia y los procesos asíncronos.

### Infraestructura prevista

| Componente | Plataforma | Responsabilidad |
| :--- | :--- | :--- |
| Frontend | Vercel | Aplicación Next.js |
| Backend | Render | API NestJS |
| Worker | Render o infraestructura compatible | Importaciones masivas y tareas asíncronas |
| Base de datos | Neon | PostgreSQL administrado |
| Redis | Servicio Redis accesible desde backend y worker | Colas y coordinación |
| CI/CD principal | GitHub Actions | Verificaciones y releases |
| CI/CD adicional | GitLab CI/CD | Verificaciones y compilación |

El backend y el worker deben utilizar la misma base de datos y el mismo Redis del entorno correspondiente.

### Servicio de correo electrónico

SIGAD UATF incorpora funcionalidades de correo electrónico para procesos como la verificación de cuentas, recuperación de contraseñas y otras notificaciones habilitadas.

El backend contempla dos mecanismos de envío:

- **SMTP:** utiliza Nodemailer para comunicarse con servidores de correo, como Gmail u otros proveedores compatibles.
- **API HTTPS:** permite utilizar un proveedor de correo transaccional compatible con la implementación del backend.

La selección se realiza mediante `MAIL_PROVIDER` y las variables de entorno correspondientes.

**Limitación del despliegue:** los servicios web gratuitos de Render restringen las conexiones SMTP salientes por los puertos 25, 465 y 587. Por tanto, para ese entorno se recomienda utilizar el proveedor HTTPS configurado en el backend.

Las credenciales y claves de API deben almacenarse exclusivamente como variables privadas del servidor. No deben exponerse mediante variables `NEXT_PUBLIC_*` ni incluirse en el repositorio.

Para más información, consultar la [guía de despliegue](docs/deployment.md).

### Configuración de despliegue

Antes de publicar una versión se deben verificar:

1. Variables de entorno de cada servicio.
2. Secretos de autenticación.
3. Conexión con PostgreSQL y Redis.
4. Migraciones pendientes.
5. Configuración del worker.
6. Orígenes HTTPS públicos.
7. Configuración de correo y almacenamiento, si se utilizan.
8. Generación y lectura de códigos QR.
9. Funcionamiento de las importaciones asíncronas.

Las variables `NEXT_PUBLIC_*` utilizadas por el navegador deben configurarse antes de construir la aplicación Next.js.

Las claves privadas deben permanecer exclusivamente en los servicios que las necesitan.

### Guía de despliegue

Para instrucciones detalladas, consultar:

**[📖 Guía de despliegue — Vercel, Render, Neon y Redis](docs/deployment.md)**

La guía incluye configuración inicial, variables por servicio, migraciones, publicación, verificaciones y solución de problemas.

---

## 🔄 Integración continua y entrega

El proyecto utiliza GitHub como repositorio principal y GitLab como espejo de código para las ramas configuradas.

### Estrategia de ramas

| Rama | Propósito |
| :--- | :--- |
| `dev` | Desarrollo e integración de funcionalidades |
| `test` | Verificaciones y pruebas previas a publicación |
| `main` | Versión principal estable |

La promoción recomendada es:

```text
dev → test → main
```

Las integraciones deben realizarse mediante el flujo de revisión y verificación configurado para el repositorio.

### GitHub Actions

El workflow principal ejecuta:

1. Instalación de dependencias.
2. Lint.
3. Pruebas automatizadas.
4. Compilación.
5. Semantic Release en `main`, cuando corresponda.

La configuración de Semantic Release utiliza los plugins del proyecto para determinar versiones, registrar cambios y gestionar releases en GitHub.

### GitLab CI/CD

El archivo `.gitlab-ci.yml` define dos etapas:

| Etapa | Operaciones |
| :--- | :--- |
| `quality` | `pnpm lint` y `pnpm test` |
| `build` | `pnpm build` |

Estas verificaciones se ejecutan para las ramas configuradas y los eventos de merge request admitidos por el workflow.

### Sincronización GitHub → GitLab

El workflow `.github/workflows/gitlab-mirror.yml` sincroniza las ramas:

```text
main
dev
test
```

También sincroniza las etiquetas Git disponibles en GitHub.

Para ello necesita un secreto `GITLAB_TOKEN` con permisos de escritura adecuados en el proyecto de GitLab.

> [!IMPORTANT]
> GitHub es la fuente principal del código y los releases. No realizar commits exclusivos directamente en las ramas sincronizadas de GitLab, porque pueden producir divergencias y rechazos de push.
>
> La sincronización requiere que GitHub Actions se ejecute correctamente y que el token y las reglas de protección de ramas permitan actualizar GitLab.

Los archivos `.github/` y `.gitlab-ci.yml` pueden coexistir en ambos repositorios sin problemas.

---

## 🧪 Comandos útiles

Todos los comandos se ejecutan desde la raíz del monorepositorio, salvo indicación contraria.

| Comando | Propósito |
| :--- | :--- |
| `pnpm dev` | Ejecutar tareas de desarrollo |
| `pnpm build` | Compilar aplicaciones y paquetes |
| `pnpm test` | Ejecutar pruebas |
| `pnpm lint` | Verificar reglas de calidad |
| `pnpm format` | Comprobar formato |
| `pnpm check-types` | Comprobar tipos |
| `pnpm generate:users` | Generar datos sintéticos |
| `pnpm test:generate:users` | Probar el generador |
| `pnpm --filter aux-system-uatf-backend worker:dev` | Ejecutar worker en desarrollo |
| `pnpm --filter aux-system-uatf-backend migration:show` | Consultar migraciones |
| `pnpm --filter aux-system-uatf-backend migration:run` | Ejecutar migraciones sobre un destino verificado |
| `docker compose up --build -d` | Iniciar servicios Docker |
| `docker compose ps` | Comprobar contenedores |
| `docker compose logs -f` | Consultar registros |
| `docker compose down` | Detener servicios |

### Pruebas de integración

Algunas suites requieren PostgreSQL, Redis u otros servicios.

Se recomienda:

- Utilizar infraestructura de pruebas aislada.
- Evitar suites destructivas contra bases compartidas.
- No ejecutar pruebas de rendimiento contra producción.
- Verificar las dependencias antes de iniciar pruebas de integración.

---

## 🔐 Seguridad

El sistema incorpora mecanismos orientados a proteger la autenticación, las operaciones académicas y la integridad de los datos.

Entre ellos:

- Autenticación JWT y gestión de sesiones.
- Refresh tokens mediante cookies HttpOnly en el flujo web.
- Control de acceso basado en roles, permisos y ámbitos académicos.
- Registro de eventos de auditoría para operaciones críticas.
- Comunicación privada entre Next.js y NestJS mediante `AUTH_TRANSPORT_KEY`.
- Validaciones adicionales para asistencia mediante QR y geolocalización.
- Procesamiento asíncrono mediante Redis y worker.

### Recomendaciones

- No incluir secretos en el repositorio.
- Utilizar HTTPS en los servicios públicos.
- No exponer variables privadas mediante `NEXT_PUBLIC_*`.
- Mantener entornos aislados de PostgreSQL y Redis.
- Aplicar migraciones de forma controlada.
- Restringir el acceso a funciones administrativas.
- No registrar datos personales o credenciales en logs.
- Verificar los permisos desde el backend, no únicamente desde la interfaz.

### Configuraciones que requieren atención especial

La asistencia QR necesita un origen HTTPS confiable y claves privadas válidas para la emisión de tokens.

Las funciones de asistencia que utilizan controles distribuidos pueden quedar temporalmente indisponibles si Redis no está accesible.

Las importaciones masivas requieren un worker activo y correctamente conectado a Redis y PostgreSQL.

---

## 📚 Documentación

| Recurso | Descripción |
| :--- | :--- |
| [Backend](apps/backend-nest/README.md) | API, autenticación, migraciones, worker y pruebas |
| [Frontend](apps/materio-dashboard/README.md) | Interfaz, configuración de Next.js y autenticación |
| [Guía de despliegue](docs/deployment.md) | Vercel, Render, Neon, Redis, migraciones y verificaciones |
| [Variables backend](apps/backend-nest/.env.example) | Configuración de NestJS |
| [Variables frontend](apps/materio-dashboard/.env.example) | Configuración de Next.js |
| [Docker Compose](docker-compose.yml) | Infraestructura local |
| [GitLab CI/CD](.gitlab-ci.yml) | Verificaciones de calidad y compilación |
| [Mirror GitHub → GitLab](.github/workflows/gitlab-mirror.yml) | Sincronización de ramas y etiquetas |

## 🎓 Contexto y uso

SIGAD UATF es un proyecto desarrollado para apoyar la gestión académica relacionada con auxiliares de docencia en Ingeniería de Sistemas de la **Universidad Autónoma Tomás Frías (UATF)**, Bolivia.

Su propósito es facilitar la administración académica, el control de asistencia, la gestión de calificaciones y la generación de informes mediante herramientas tecnológicas centralizadas.

---

<div align="center">

**SIGAD UATF** · Universidad Autónoma Tomás Frías

<sub>Ingeniería de Sistemas · Documentación técnica del monorepositorio</sub>

<a href="#inicio">↑ Volver al inicio</a>

</div>