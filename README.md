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

> [!NOTE]
> **Estado:** proyecto en desarrollo y validación. La presencia de una funcionalidad en el código no implica que esté habilitada o certificada para producción.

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

```bash
git clone <URL_DE_TU_REPOSITORIO>
cd auxSystemUATF
pnpm install
```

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
| 📖 Swagger UI | http://localhost:3001/api |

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

El proyecto incluye herramientas auxiliares desarrolladas en **Python** para generar datos sintéticos destinados a pruebas funcionales, importaciones masivas y evaluaciones de rendimiento.

Estas herramientas se encuentran en el directorio [`tools/test-data/`](tools/test-data/).

### 📂 Estructura

```text
tools/
└── test-data/
    ├── requirements.txt
    ├── <script-generador>.py
    ├── .venv/                   # Entorno virtual local
    └── output/                  # Archivos generados
```

> [!NOTE]
> El generador utiliza Python y sus propias dependencias. No necesita ejecutarse mediante PNPM ni Turborepo.
>
> El directorio `output/` está excluido del control de versiones mediante `.gitignore`. El entorno virtual también debe mantenerse fuera del repositorio.

### 👥 Generador de usuarios

El generador crea **10.000 usuarios sintéticos**, con identificadores únicos y datos preparados para probar la importación masiva de usuarios del sistema.

<div align="center">

| Característica | Configuración |
| :--- | :--- |
| 🐍 Lenguaje | Python |
| 👥 Usuarios generados | **10.000** |
| 🎲 Semilla aleatoria | `2026` |
| 🪪 CI | Único por usuario |
| 🎓 RU | Único por usuario |
| 📧 Email | `student000001@example.test` y siguientes |
| 📊 Grupos | A, B, C, D y E |
| 📁 Formatos | CSV y Excel (`.xlsx`) |

</div>

El generador es reproducible: al utilizar la misma semilla y configuración, produce los mismos datos.

### 🚀 Instalación y ejecución

<details>
<summary><strong>1. Crear y activar el entorno virtual</strong></summary>

Desde la raíz del repositorio:

```powershell
cd tools/test-data

python -m venv .venv
```

Activar el entorno virtual en **Windows PowerShell**:

```powershell
.\.venv\Scripts\Activate.ps1
```

En Linux o macOS:

```bash
source .venv/bin/activate
```

</details>

<details>
<summary><strong>2. Instalar las dependencias</strong></summary>

Con el entorno virtual activado:

```bash
python -m pip install -r requirements.txt
```

El generador utiliza `openpyxl` para crear archivos Excel. Los módulos `csv`, `random` y `pathlib` forman parte de la biblioteca estándar de Python.

</details>

<details>
<summary><strong>3. Ejecutar el generador</strong></summary>

Desde `tools/test-data/`:

```bash
python generate_users.py
```

Al terminar, el programa informa:

- Cantidad total de usuarios.
- Validación de CI únicos.
- Validación de RU únicos.
- Validación de correos únicos.
- Cantidad de usuarios por grupo.
- Rutas de los archivos generados.

</details>

<details>
<summary><strong>4. Desactivar el entorno virtual</strong></summary>

```bash
deactivate
```

</details>

### 📦 Archivos generados

El generador crea automáticamente el directorio `output/` y los siguientes archivos:

| Archivo | Registros | Propósito |
| :--- | ---: | :--- |
| `master-users.csv` | 10.000 | Dataset maestro con información adicional |
| `users-100.xlsx` | 100 | Pruebas pequeñas de importación |
| `users-1000.xlsx` | 1.000 | Pruebas de volumen intermedio |
| `users-5000.xlsx` | 5.000 | Pruebas de importación masiva |
| `users-10000.xlsx` | 10.000 | Pruebas de carga con el conjunto completo |

Todos se guardan en:

```text
tools/test-data/output/
```

### 📋 Estructura de los Excel

Los archivos Excel contienen únicamente las columnas utilizadas por el generador para las pruebas de importación:

| Nombres | Apellidos | CI | RU | Email |
| :--- | :--- | :--- | :--- | :--- |
| Nombre sintético | Apellidos sintéticos | 900000001 | 99000001 | student000001@example.test |

> [!TIP]
> Los Excel incluyen encabezados en negrita, dimensiones de columna ajustadas y la primera fila congelada para facilitar su inspección.

### 🗂️ Dataset maestro

`master-users.csv` contiene información adicional para preparar futuras pruebas académicas.

```text
index,name,lastname,ci,ru,email,test_group
```

El campo `test_group` organiza los 10.000 usuarios en cinco grupos:

| Grupo | Usuarios |
| :---: | ---: |
| A | 2.000 |
| B | 2.000 |
| C | 2.000 |
| D | 2.000 |
| E | 2.000 |
| **Total** | **10.000** |

Estos grupos **no forman parte de los Excel de importación**.

Se utilizan como referencia para preparar posteriormente asignaciones a carreras, materias y matrículas.

### ⚙️ Personalización

Las principales constantes del script son:

```python
SEED = 2026
TOTAL_USERS = 10_000

CI_BASE = 900_000_000
RU_BASE = 99_000_000

EXCEL_SIZES = [100, 1_000, 5_000, 10_000]
```

Es posible modificar los tamaños de los Excel o la cantidad de usuarios.

> [!IMPORTANT]
> Si se modifica `TOTAL_USERS`, también deben revisarse `EXCEL_SIZES` y la lógica de distribución de grupos, que actualmente está diseñada para cinco grupos de 2.000 usuarios.
>
> El script valida que los CI, RU y correos sean únicos y que los campos obligatorios no estén vacíos.

### 🛡️ Seguridad y buenas prácticas

> [!WARNING]
> **Uso exclusivo en desarrollo y pruebas.**
>
> - Los usuarios son sintéticos y no representan registros institucionales.
> - No importar estos archivos en una base de datos de producción.
> - Utilizar PostgreSQL aislado para pruebas de carga e importaciones.
> - No incluir archivos generados ni entornos virtuales en el repositorio.
> - No utilizar los resultados como métricas de rendimiento de producción.

---

## 🐳 Docker Compose

El archivo `docker-compose.yml` define **cinco servicios**: PostgreSQL, Redis, backend, worker y frontend.

```bash
# Construir e iniciar
docker compose up --build

# Ejecutar en segundo plano
docker compose up -d --build

# Detener sin eliminar volúmenes
docker compose down
```

> [!WARNING]
> El Compose incluye credenciales PostgreSQL de desarrollo y requiere `apps/backend-nest/.env`. **No reutilices esa configuración sin revisión para producción.** Evita `docker compose down -v` si necesitas conservar los datos de los volúmenes.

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

## 🔄 Integración y entrega continua

Se prevé migrar la automatización de calidad y publicación a **GitLab CI/CD**. La configuración definitiva de `.gitlab-ci.yml` y sus variables protegidas debe crearse y verificarse antes de considerar el pipeline operativo.

Las comprobaciones esperadas son instalación con lockfile, lint, pruebas y compilación. La gestión de versiones puede apoyarse en Conventional Commits y Semantic Release **una vez adaptada su configuración a GitLab**.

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

### Licencias

El backend declara `UNLICENSED` y el paquete frontend declara `Commercial`. Las licencias de componentes y dependencias, incluido Materio, deben revisarse antes de redistribuir el proyecto. Este README no otorga por sí mismo una licencia de uso adicional.

---

<div align="center">

**SIGAD UATF** · Universidad Autónoma Tomás Frías

<sub>Ingeniería de Sistemas · Documentación técnica del monorepo</sub>

<a href="#inicio">↑ Volver al inicio</a>

</div>
