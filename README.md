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

**[✨ Funcionalidades](#-funcionalidades)** · **[🧰 Tecnologías](#-tecnologías)** · **[🚀 Inicio rápido](#-inicio-rápido)** · **[🐳 Docker](#-docker-compose)** · **[📚 Documentación](#-documentación)**

</div>

---

## ✨ Funcionalidades

| Área | Capacidades |
| :--- | :--- |
| 👥 **Administración** | Usuarios, roles, permisos, facultades, carreras, materias, semestres y matrículas. |
| 📝 **Calificaciones** | Prácticas, notas, criterios de evaluación, ponderaciones y gestión individual o masiva. |
| 📍 **Asistencia** | Sesiones, registro manual, QR, geolocalización y modo combinado. |
| 📊 **Informes** | Preparación, generación y descarga de informes académicos. |
| 📥 **Importaciones** | Procesamiento de datos administrativos y académicos, incluidos trabajos asíncronos. |
| 🛡️ **Auditoría** | Evidencia transaccional de cambios y consulta autorizada del historial. |
| 🔐 **Seguridad** | JWT, sesiones, opción «Recuérdame» y controles de acceso. |

## 🧰 Tecnologías

| Capa | Tecnologías |
| :---: | :--- |
| **Frontend** | Next.js 14 · React 18 · MUI v5 · Materio · Axios |
| **Backend** | NestJS 11 · TypeORM · PostgreSQL |
| **Procesos** | Redis · BullMQ · Worker NestJS |
| **Monorepo** | PNPM Workspaces · Turborepo · TypeScript |
| **Calidad** | Jest · Vitest · ESLint · Prettier |
| **Infraestructura** | Docker Compose · GitLab CI/CD *(por configurar)* |

## 🏗️ Arquitectura

```text
auxSystemUATF/
├── apps/
│   ├── backend-nest/          # API REST y worker
│   └── materio-dashboard/     # Interfaz web
├── packages/
│   ├── grade-calculations/    # Reglas de cálculo compartidas
│   └── password-policy/      # Política de contraseñas compartida
├── docker-compose.yml
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── turbo.json
```

```text
Navegador ──► Next.js :3000 ──► NestJS :3001 ──► PostgreSQL :5432
                                      │
                                      └──► Redis :6379 ◄── Worker BullMQ
```

Los paquetes bajo `packages/` comparten lógica entre las aplicaciones; la instalación de dependencias se realiza desde la **raíz del monorepo**.

| ⚙️ **Backend** | 🎨 **Frontend** |
| :--- | :--- |
| NestJS, PostgreSQL, autenticación y procesamiento asíncrono. | Next.js, Materio y experiencia de usuario. |
| [Explorar backend](apps/backend-nest/README.md) | [Explorar frontend](apps/materio-dashboard/README.md) |

## 🚀 Inicio rápido

### 1. Requisitos

| Herramienta | Recomendación |
| :--- | :--- |
| Node.js | **24.14.1** (versión de referencia del workflow existente) |
| PNPM | **10.33.0** |
| PostgreSQL | Disponible localmente o con Docker |
| Redis | Necesario para las funcionalidades que usan colas o coordinación compartida |
| Docker Compose | Opcional, para iniciar los servicios con contenedores |

> El `package.json` declara `node >=18`; se recomienda Node 24.14.1 para mantener un entorno consistente. Verifica también la compatibilidad de las dependencias y herramientas locales.

### 2. Clonar e instalar

El código fuente del proyecto se encuentra disponible en **GitHub** y **GitLab**. Ambos repositorios se mantienen sincronizados, por lo que puede utilizarse cualquiera de las dos plataformas para obtener el proyecto.

**Opción A — Clonar desde GitHub**

```shell
git clone https://github.com/sergioapaza4020/auxSystemUATF.git
```

**Opción B — Clonar desde GitLab**

```shell
git clone https://gitlab.com/Zergio23/auxsystemuatf.git auxSystemUATF
```

Una vez clonado el repositorio, ingresar al directorio del proyecto e instalar las dependencias:

```shell
cd auxSystemUATF
pnpm install
```

**Requisitos previos:** Node.js 24.14.1 y PNPM 10.33.0.

El proyecto utiliza un monorepositorio administrado mediante PNPM Workspaces y Turborepo.
---

### 3. Configurar el entorno

Crear los archivos locales a partir de los ejemplos versionados:

```text
apps/backend-nest/.env.example          → apps/backend-nest/.env
apps/materio-dashboard/.env.example     → apps/materio-dashboard/.env.local
```

Configurar al menos las conexiones, secretos JWT y orígenes de autenticación. La variable privada `AUTH_TRANSPORT_KEY` debe coincidir en ambos servicios y **no** llevar el prefijo `NEXT_PUBLIC_`.

<details>
<summary><strong>🔒 Recomendaciones de configuración</strong></summary>

- Nunca confirmar archivos `.env` con secretos.
- No ejecutar scripts de migración ni pruebas destructivas contra bases institucionales.
- Utilizar HTTPS para los orígenes públicos en producción.
- No compartir Redis de desarrollo con otros entornos.
- Consultar los archivos `.env.example` para conocer todas las variables soportadas.

</details>

### 4. Iniciar los servicios

Con PostgreSQL y Redis configurados:

```bash
pnpm dev
```

| Servicio | Dirección local habitual |
| :--- | :--- |
| 🌐 Interfaz | http://localhost:3000 |
| ⚙️ API | http://localhost:3001/api |

**Importante:** Swagger UI comparte la ruta base `/api` en la configuración actual; las rutas REST utilizan también ese prefijo.

Para ejecutar procesos por separado:

```bash
# Backend
pnpm --filter aux-system-uatf-backend dev

# Frontend
pnpm --filter aux-system-uatf-frontend dev

# Worker de importaciones (en otra terminal)
pnpm --filter aux-system-uatf-backend worker:dev
```

---


## 🧪 Herramientas y generación de datos de prueba

El generador crea **10.000 usuarios sintéticos** por defecto para pruebas funcionales, importaciones masivas y evaluaciones de rendimiento. Usa TypeScript con `tsx`, Faker con la configuración regional española para nombres y apellidos, ExcelJS para los libros y la API de archivos de Node.js para el CSV.

### 📂 Estructura

```text
tools/
└── test-data/
    ├── generate-users.ts
    ├── generate-users.test.ts
    └── output/                  # Archivos generados, excluidos de Git
```

### 🚀 Instalación y ejecución

Con Node.js 24.14.1 y PNPM 10.33.0, ejecuta desde la raíz del monorepositorio:

```powershell
pnpm install --frozen-lockfile
pnpm generate:users
pnpm generate:users --total 1000 --seed 2026
pnpm test:generate:users
```

`--total` y `--seed` son independientes y opcionales. `--total` acepta un entero positivo y tiene un valor predeterminado de `10000`. `--seed` acepta un entero desde 0 y tiene un valor predeterminado de `2026`. Ambos argumentos admiten como máximo 4294967295. El consumo de memoria crece con el total solicitado.

La misma semilla, cantidad y versiones de dependencias producen los mismos archivos. Al terminar, el generador informa la semilla, el total, los identificadores y correos únicos, los usuarios por grupo y las rutas escritas.

### 📦 Archivos generados

| Archivo | Registros por defecto | Propósito |
| :--- | ---: | :--- |
| `master-users.csv` | 10.000 | Dataset maestro con información adicional |
| `users-100.xlsx` | 100 | Pruebas pequeñas de importación |
| `users-1000.xlsx` | 1.000 | Pruebas de volumen intermedio |
| `users-5000.xlsx` | 5.000 | Pruebas de importación masiva |
| `users-10000.xlsx` | 10.000 | Pruebas de carga con el conjunto completo |

Los archivos se guardan en `tools/test-data/output/`. Cada Excel contiene la cantidad indicada en su nombre y toma los primeros registros del CSV. Si se solicitan menos usuarios que un tamaño de Excel, ese archivo se omite. Por ejemplo, con `--total 1000` se escriben el CSV, `users-100.xlsx` y `users-1000.xlsx`. Por debajo de 100 usuarios se escribe solo el CSV. Los archivos del mismo nombre se reemplazan al generarlos y los Excel de ejecuciones anteriores pueden seguir presentes en el directorio.

### 📋 Estructura de los Excel

| Nombres | Apellidos | CI | RU | Email |
| :--- | :--- | :--- | :--- | :--- |
| Nombre sintético | Apellidos sintéticos | 900000001 | 99000001 | student000001@example.test |

La hoja `Usuarios` incluye los encabezados requeridos por la importación masiva, en negrita, con la primera fila congelada y anchos de columna ajustados. CI y RU se guardan como texto.

### 🗂️ Dataset maestro

`master-users.csv` utiliza UTF-8 con BOM para su lectura en Excel y contiene estas columnas:

```text
index,name,lastname,ci,ru,email,test_group
```

Los grupos ocupan bloques consecutivos. Cuando el total no es divisible entre cinco, los primeros grupos reciben un registro adicional, empezando por A. Usa el campo `test_group` del CSV para preparar asignaciones a carreras, materias y matrículas.

| Grupo | Usuarios por defecto |
| :---: | ---: |
| A | 2.000 |
| B | 2.000 |
| C | 2.000 |
| D | 2.000 |
| E | 2.000 |
| **Total** | **10.000** |

### ⚙️ Personalización y validaciones

Usa los argumentos para variar el volumen y los nombres. Aproximadamente el 35 % de los usuarios recibe un segundo nombre. Cada usuario tiene dos apellidos distintos. CI, RU y correo se generan en secuencia a partir del índice, que empieza en 1. Para cambiar los tamaños de los Excel, ajusta `EXCEL_SIZES` en el script.

El generador comprueba el total, la unicidad de CI, RU y correo, los campos obligatorios, los grupos y los tamaños de los Excel. Los libros respetan el límite de 5 MiB de la importación. Si se produce un error, el comando muestra el motivo y termina con un código distinto de cero.

### 🛡️ Seguridad y buenas prácticas

> [!WARNING]
> **Uso exclusivo en desarrollo y pruebas.**
>
> - Los usuarios son sintéticos y los correos utilizan el dominio reservado `example.test`.
> - Realiza las pruebas de importación y carga con un PostgreSQL aislado de producción.
> - Mantén los archivos generados fuera del control de versiones.
> - Usa los resultados de carga como referencia del entorno de pruebas.

---

### Entorno de desarrollo con Docker Compose

El proyecto dispone de una configuración de Docker Compose que permite ejecutar localmente los servicios necesarios para el funcionamiento del sistema académico.

Los servicios disponibles son:

| Servicio | Descripción | Puerto |
|---|---|---|
| Frontend | Interfaz web desarrollada en Next.js | 3000 |
| Backend | API REST desarrollada en NestJS | 3001 |
| PostgreSQL | Base de datos local de desarrollo | 5432 |
| Redis | Gestión de colas y operaciones temporales | 6379 |
| Worker | Procesamiento de trabajos de importación masiva | No expone puerto |

**Iniciar los servicios**

Desde la raíz del proyecto, con Docker disponible y las variables de entorno locales configuradas:

```shell
docker compose up --build -d
```

**Consultar el estado de los servicios**

```shell
docker compose ps
```

**Consultar los registros**

```shell
docker compose logs -f
```

**Detener los servicios**

```shell
docker compose down
```

Los datos de PostgreSQL y Redis se almacenan en volúmenes persistentes de Docker, por lo que se conservan al detener los contenedores normalmente.

### Base de datos local y remota

El sistema admite dos entornos de base de datos:

- **Desarrollo local:** PostgreSQL 18 ejecutado mediante Docker Compose.
- **Despliegue:** PostgreSQL administrado en Neon, configurado mediante la variable de entorno `DATABASE_URL`.

Por defecto, Docker Compose utiliza la base de datos local, independientemente de la configuración remota del despliegue.

La base de datos local se recomienda para pruebas funcionales, importaciones masivas y evaluaciones de rendimiento sin afectar la información del entorno remoto.

**Importante:** no utilizar la base de datos de producción para pruebas destructivas o de carga. Las credenciales y cadenas de conexión deben mantenerse fuera del control de versiones.

---

## 🧪 Comandos útiles

Todos estos comandos se ejecutan desde la raíz:

| Comando | Propósito |
| :--- | :--- |
| `pnpm dev` | Arrancar tareas de desarrollo del monorepo |
| `pnpm build` | Compilar aplicaciones y paquetes |
| `pnpm test` | Ejecutar pruebas configuradas |
| `pnpm lint` | Revisar reglas de estilo y calidad |
| `pnpm format` | Comprobar formato |
| `pnpm check-types` | Ejecutar comprobaciones de tipos disponibles |
| `pnpm --filter aux-system-uatf-backend migration:show` | Consultar migraciones |
| `pnpm --filter aux-system-uatf-backend migration:run` | Ejecutar migraciones **solo sobre un destino verificado** |

<details>
<summary><strong>🧪 Sobre las pruebas de integración</strong></summary>

Algunas suites requieren bases de datos temporales, Redis u otros servicios. El resultado de una suite local no equivale por sí solo a la validación de producción. Usa infraestructura desechable, y evita la ejecución paralela de suites que compartan recursos destructivos.

</details>

## 🔐 Seguridad

- La API aplica autenticación, autorización y validación de permisos.
- La consola de auditoría implementada mantiene acceso restrictivo para SUPERADMIN con asignación activa comprobada en backend.
- Las operaciones críticas registran evidencia transaccional.
- La comunicación de autenticación entre Next.js y NestJS utiliza una clave privada compartida.
- Los refresh tokens del flujo web se gestionan mediante cookies HttpOnly.
- Los secretos y datos personales no deben incluirse en logs ni documentación.

## 📚 Documentación

| Recurso | Descripción |
| :--- | :--- |
| [Backend](apps/backend-nest/README.md) | API, migraciones, autenticación, worker y pruebas |
| [Frontend](apps/materio-dashboard/README.md) | Interfaz, configuración Next.js, autenticación y pruebas |
| [Variables backend](apps/backend-nest/.env.example) | Plantilla de configuración de NestJS |
| [Variables frontend](apps/materio-dashboard/.env.example) | Plantilla de configuración de Next.js |

## 🎓 Contexto y uso

Proyecto desarrollado para apoyar los procesos académicos de auxiliares de docencia en Ingeniería de Sistemas de la **Universidad Autónoma Tomás Frías (UATF)**, Bolivia.

---

<div align="center">

**SIGAD UATF** · Universidad Autónoma Tomás Frías

<sub>Ingeniería de Sistemas · Documentación técnica del monorepo</sub>

<a href="#inicio">↑ Volver al inicio</a>

</div>
