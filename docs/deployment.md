# ☁️ Guía de despliegue — SIGAD UATF

**Sistema de Gestión Académica de Auxiliares de Docencia**  
**Universidad Autónoma Tomás Frías · Ingeniería de Sistemas**

[🏠 README principal](../README.md) · [⚙️ Backend](../apps/backend-nest/README.md) · [🎨 Frontend](../apps/materio-dashboard/README.md)

---

## 1. Objetivo

Este documento describe el procedimiento recomendado para configurar, desplegar, actualizar y verificar SIGAD UATF utilizando servicios administrados.

Está dirigido a desarrolladores y responsables técnicos de la aplicación.

La guía contempla los siguientes componentes:

| Componente | Tecnología | Plataforma prevista |
| :--- | :--- | :--- |
| Frontend | Next.js 14 | Vercel |
| Backend | NestJS 11 | Render |
| Worker | NestJS / BullMQ | Render o servicio de ejecución compatible |
| Base de datos | PostgreSQL | Neon |
| Colas y coordinación | Redis | Servicio Redis accesible desde Render |
| Control de versiones | Git | GitHub y GitLab |
| CI/CD | GitHub Actions y GitLab CI/CD | GitHub y GitLab |

> [!IMPORTANT]
> Los comandos, variables y rutas de este documento deben contrastarse con el estado del código y la configuración real de cada plataforma antes de un despliegue. No se incluyen valores privados ni credenciales de infraestructura.

## 2. Arquitectura de despliegue

```text
                   USUARIO
                      │
                      ▼
                Navegador HTTPS
                      │
                      ▼
              ┌───────────────┐
              │    VERCEL     │
              │ Next.js 14    │
              │ Frontend      │
              └───────┬───────┘
                      │ HTTPS
                      ▼
              ┌───────────────┐
              │    RENDER     │
              │ API NestJS    │
              └───┬───────┬───┘
                  │       │
          ┌───────┘       └────────┐
          ▼                        ▼
   ┌───────────────┐       ┌───────────────┐
   │     NEON      │       │     REDIS     │
   │  PostgreSQL   │       │ BullMQ/colas  │
   └───────▲───────┘       └───────┬───────┘
           │                       │
           │                ┌──────▼────────┐
           └────────────────│    WORKER     │
                            │ Importaciones │
                            └───────────────┘
```

### 2.1 Responsabilidades

**Frontend:** presenta las páginas de acceso, materias, calificaciones, asistencias, informes y administración. Gestiona la parte web de la autenticación mediante handlers de Next.js.

**Backend:** procesa las operaciones académicas, autenticación, autorización, persistencia y comunicación con servicios externos.

**Worker:** ejecuta trabajos asíncronos, especialmente importaciones masivas. Debe mantenerse activo cuando se utilicen estas funciones.

**Neon:** proporciona la base PostgreSQL del entorno desplegado.

**Redis:** coordina colas BullMQ y operaciones temporales o distribuidas, incluyendo controles aplicados a determinadas funciones de asistencia.

### 2.2 Principios de separación

- Cada entorno debe contar con conexiones y secretos propios.
- La API y el worker deben utilizar el mismo Redis y la misma base de datos del entorno correspondiente.
- Los servicios públicos deben utilizar HTTPS.
- Las credenciales de Neon, Redis y almacenamiento no deben exponerse al navegador.
- El entorno de desarrollo no debe compartir colas con producción.
- Las pruebas destructivas deben realizarse en infraestructura aislada.

---

## 3. Preparación del repositorio

El código fuente está disponible en:

**GitHub**

```text
https://github.com/sergioapaza4020/auxSystemUATF
```

**GitLab**

```text
https://gitlab.com/Zergio23/auxsystemuatf
```

GitHub se utiliza como repositorio principal.

Las ramas sincronizadas son:

```text
main
dev
test
```

Se recomienda desplegar la rama estable correspondiente al entorno previsto y no utilizar ramas de trabajo temporales como fuente de producción.

### 3.1 Requisitos técnicos

- Node.js 24.14.1.
- PNPM 10.33.0.
- Acceso a los proyectos de Vercel, Render y Neon.
- Redis accesible desde los servicios de Render.
- Permisos para configurar variables de entorno.
- Acceso a los registros de compilación y ejecución.

### 3.2 Instalación local para comprobaciones

```shell
git clone https://github.com/sergioapaza4020/auxSystemUATF.git
cd auxSystemUATF

pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm build
```

La compilación y las pruebas deben completarse antes de publicar una nueva versión.

Algunas pruebas de integración pueden necesitar PostgreSQL, Redis o recursos aislados adicionales.

---

## 4. Configurar PostgreSQL en Neon

Neon se utiliza como servicio de base de datos PostgreSQL para los entornos remotos.

### 4.1 Preparar la base de datos

1. Ingresar al panel de Neon.
2. Seleccionar el proyecto correspondiente a SIGAD UATF.
3. Identificar la rama y la base de datos destinadas al entorno.
4. Obtener la cadena de conexión PostgreSQL desde el panel.
5. Confirmar que el usuario utilizado tenga los permisos necesarios.
6. Mantener la cadena fuera del repositorio.

La variable principal es:

```dotenv
DATABASE_URL=postgresql://USUARIO:CONTRASENA@HOST/BASE_DE_DATOS?sslmode=require
```

El valor anterior es ilustrativo; debe sustituirse por la cadena de conexión proporcionada por Neon.

### 4.2 Aislamiento

Se recomienda separar:

| Entorno | Base de datos |
| :--- | :--- |
| Desarrollo | PostgreSQL local |
| Pruebas | PostgreSQL aislado o rama de prueba de Neon |
| Producción | Base PostgreSQL del entorno productivo |

No ejecutar pruebas de carga sobre la base productiva.

### 4.3 Migraciones

El proyecto utiliza TypeORM para gestionar cambios en la estructura de la base de datos.

Desde la raíz del monorepositorio:

```shell
pnpm --filter aux-system-uatf-backend migration:show
```

Para ejecutar migraciones:

```shell
pnpm --filter aux-system-uatf-backend migration:run
```

> [!CAUTION]
> **Confirmar siempre el destino real de `DATABASE_URL` antes de ejecutar migraciones.**
>
> No ejecutar migraciones destructivas sin revisar sus efectos y disponer de una estrategia de recuperación.

### 4.4 Secuencia recomendada

1. Verificar la rama y base de datos de Neon.
2. Realizar respaldo o preparar un punto de recuperación compatible.
3. Revisar las migraciones pendientes y sus efectos.
4. Comprobar las migraciones en un entorno aislado.
5. Aplicar las migraciones aprobadas mediante un proceso controlado.
6. Verificar que la estructura resultante sea compatible con la versión de la aplicación.
7. Publicar o habilitar la nueva versión según las dependencias entre código y esquema.

No asumir que siempre es seguro aplicar migraciones antes del código: algunos cambios requieren una secuencia específica de compatibilidad.

---

## 5. Configurar Redis

Redis es necesario para las operaciones asíncronas y los controles distribuidos implementados por el sistema.

### 5.1 Preparar el servicio

Crear o identificar un servicio Redis accesible desde la API y el worker.

Obtener los parámetros de conexión:

```dotenv
REDIS_HOST=HOST_REDIS
REDIS_PORT=6379
REDIS_PASSWORD=CONTRASENA_SI_CORRESPONDE
```

Los valores reales dependen del proveedor.

### 5.2 Requisitos de conectividad

- La API debe poder conectarse a Redis.
- El worker debe poder conectarse al mismo Redis.
- El servicio debe estar disponible durante el procesamiento de trabajos.
- Las conexiones deben cumplir los requisitos de red y TLS del proveedor.
- Los entornos distintos deben utilizar Redis separados o una configuración de aislamiento comprobada.

> [!IMPORTANT]
> Antes de utilizar Redis administrado que exija TLS, verificar que la configuración actual del cliente Redis/BullMQ del backend soporte y habilite explícitamente esa conexión. No asumir que una contraseña o una URL de Redis bastan para activar TLS.

### 5.3 Redis en Render

Si se utiliza un servicio Redis con conectividad privada desde Render:

1. Obtener el host interno asignado.
2. Configurar sus credenciales en el backend y el worker.
3. Comprobar que ambos servicios puedan alcanzarlo.
4. Validar las operaciones que dependen de Redis.

Los hosts privados del proveedor normalmente no son accesibles desde una computadora local fuera de su red.

### 5.4 Funciones dependientes

Redis participa en:

- Colas de importación masiva.
- Coordinación de trabajos asíncronos.
- Controles distribuidos relacionados con la asistencia.
- Otras operaciones temporales que utilicen Redis en la implementación.

Si Redis no está disponible, algunas operaciones pueden responder con errores de servicio temporalmente no disponible.

---

## 6. Desplegar el backend en Render

El backend corresponde a la aplicación:

```text
apps/backend-nest/
```

### 6.1 Crear el servicio

1. Ingresar a Render.
2. Crear un servicio web desde el repositorio.
3. Seleccionar la rama correspondiente al entorno.
4. Configurar Node.js o el mecanismo de despliegue compatible.
5. Mantener la raíz del monorepositorio como contexto para los comandos que requieren paquetes compartidos.
6. Configurar el comando de compilación.
7. Configurar el comando de arranque.
8. Añadir las variables de entorno.
9. Desplegar y revisar los logs.

### 6.2 Comandos de compilación

Si se utiliza un servicio Node.js con el directorio raíz del repositorio, una secuencia de referencia es:

```shell
corepack enable
corepack prepare pnpm@10.33.0 --activate

pnpm install --frozen-lockfile

pnpm --filter aux-system-uatf-backend build
pnpm --filter aux-system-uatf-backend reports:check-assets
pnpm --filter aux-system-uatf-backend worker:build
```

Estos comandos deben configurarse en Render de acuerdo con el tipo de servicio y su entorno de ejecución.

El backend utiliza recursos de paquetes compartidos, por lo que no debe copiarse únicamente `apps/backend-nest/` ignorando las dependencias del monorepositorio.

### 6.3 Comando de arranque

Desde la raíz del repositorio:

```shell
cd apps/backend-nest && node dist/main
```

En un servicio Render, configurar el puerto mediante la variable `PORT` proporcionada o esperada por la plataforma.

La aplicación NestJS debe escuchar en el puerto configurado y en una interfaz accesible para el servicio, según la implementación de arranque.

No asumir que el puerto 3001 utilizado localmente será necesariamente el mismo del entorno administrado.

### 6.4 Variables principales del backend

| Variable | Propósito |
| :--- | :--- |
| `NODE_ENV` | Entorno de ejecución, normalmente `production` |
| `PORT` | Puerto de escucha |
| `FRONTEND_URL` | Origen público permitido del frontend |
| `DATABASE_URL` | PostgreSQL de Neon |
| `REDIS_HOST` | Host de Redis |
| `REDIS_PORT` | Puerto Redis |
| `REDIS_PASSWORD` | Credencial Redis, cuando corresponda |
| `JWT_ACCESS_SECRET` | Secreto JWT de acceso |
| `JWT_ACCESS_REFRESH` | Secreto JWT de refresh |
| `JWT_ACCESS_SECRET_EXPIRES_IN` | Duración de token de acceso |
| `JWT_ACCESS_REFRESH_EXPIRES_IN` | Configuración de duración del refresh |
| `AUTH_SESSION_TTL` | Duración absoluta de sesión no recordada |
| `AUTH_REMEMBERED_SESSION_TTL` | Duración absoluta de sesión recordada |
| `AUTH_TRANSPORT_KEY` | Clave privada compartida con Next.js |
| `PASSWORD_RECOVERY_HMAC_KEY` | Clave privada del flujo de recuperación |

La lista no sustituye al archivo:

```text
apps/backend-nest/.env.example
```

Es necesario completar las variables adicionales exigidas por las funcionalidades habilitadas.

### 6.5 Clave de autenticación entre servicios

Generar una clave segura:

```shell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Asignar el mismo valor a:

```text
Render Backend:
AUTH_TRANSPORT_KEY

Vercel Frontend:
AUTH_TRANSPORT_KEY
```

La clave debe permanecer privada.

### 6.6 Correo electrónico

El backend soporta configuración de correo mediante SMTP o proveedor HTTP, según la implementación.

Variables relevantes:

```text
MAIL_PROVIDER
MAIL_FROM
MAIL_VERIFICATION_ORIGIN
MAIL_API_KEY
SMTP_HOST
SMTP_PORT
SMTP_SECURE
SMTP_USER
SMTP_PASSWORD
SMTP_FROM
```

La selección del proveedor debe concordar con el código y la configuración de la cuenta utilizada.

No es necesario configurar simultáneamente credenciales reales para dos proveedores si solo se utilizará uno.

Se debe verificar la entrega de correos para las funciones habilitadas antes de considerar el servicio listo.

### 6.7 Almacenamiento de archivos

Para las funcionalidades que utilizan almacenamiento compatible con S3, revisar:

```text
AWS_ENDPOINT_URL_S3
AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY
AWS_REGION
AVATAR_STORAGE_BUCKET
```

Estas variables son privadas y deben configurarse únicamente en el backend.

Las credenciales y los permisos deben corresponder al bucket y al entorno apropiados.

### 6.8 Comprobaciones del backend

Una vez publicado:

1. Confirmar que el proceso inicie sin errores.
2. Verificar la conexión a PostgreSQL.
3. Verificar la conexión a Redis.
4. Comprobar las rutas disponibles de la API.
5. Revisar los errores de autenticación y autorización.
6. Confirmar que las migraciones necesarias estén aplicadas.
7. Revisar los logs sin exponer secretos.

---

## 7. Desplegar el worker

El worker ejecuta tareas independientes de las solicitudes HTTP.

El comando de ejecución compilada del proyecto es:

```shell
pnpm --filter aux-system-uatf-backend worker:prod
```

Su punto de entrada compilado corresponde a:

```text
apps/backend-nest/dist-worker/worker
```

### 7.1 Preparar el servicio

Crear un servicio independiente del backend cuando el proveedor y el plan contratado lo permitan.

El tipo de servicio debe ser adecuado para ejecutar procesos de larga duración sin exponer una API HTTP.

> [!NOTE]
> La disponibilidad de servicios de tipo background worker puede depender del plan del proveedor. Si el plan no lo permite, se requiere otra modalidad de ejecución persistente compatible; no basta con configurar el worker como una función que finaliza después de una solicitud.

### 7.2 Compilación

El worker requiere una compilación específica:

```shell
pnpm --filter aux-system-uatf-backend worker:build
```

También necesita las dependencias compartidas del backend.

Si se utiliza el Dockerfile del backend, verificar que la imagen incluya tanto la compilación de la API como `dist-worker`.

### 7.3 Arranque

Desde la raíz del monorepositorio:

```shell
cd apps/backend-nest && node dist-worker/worker
```

El comando debe ajustarse si la salida real de la compilación utiliza otra ruta.

### 7.4 Variables principales

| Variable | Propósito |
| :--- | :--- |
| `NODE_ENV` | Entorno de ejecución |
| `DATABASE_URL` | Misma base de datos que la API |
| `REDIS_HOST` | Mismo Redis que la API |
| `REDIS_PORT` | Puerto Redis |
| `REDIS_PASSWORD` | Credencial Redis, si se utiliza |
| `BULK_USER_IMPORT_BATCH_SIZE` | Tamaño de lote |
| `BULK_USER_IMPORT_BCRYPT_CONCURRENCY` | Concurrencia de hash |
| `BULK_USER_IMPORT_JOB_CONCURRENCY` | Concurrencia de trabajos |
| `ATTENDANCE_AUTHORIZATION_CLEANUP_ENABLED` | Habilitación de limpieza de autorizaciones de asistencia, cuando proceda |

Las demás variables deben ajustarse a los módulos cargados realmente por el worker.

No habilitar procesos automáticos de limpieza sin revisar previamente los requisitos de esquema, retención y operación.

### 7.5 Verificación

1. Confirmar que el proceso permanezca activo.
2. Comprobar la conexión con Redis.
3. Comprobar la conexión con PostgreSQL.
4. Ejecutar una importación pequeña en un entorno de pruebas.
5. Confirmar el procesamiento del trabajo.
6. Revisar errores y estados finales de los registros.

> [!WARNING]
> No probar importaciones de 10.000 usuarios sobre la base de datos de producción. Utilizar entornos aislados para evaluar concurrencia y rendimiento.

---

## 8. Desplegar el frontend en Vercel

El frontend corresponde a:

```text
apps/materio-dashboard/
```

### 8.1 Crear el proyecto

1. Ingresar a Vercel.
2. Importar el repositorio principal de GitHub.
3. Seleccionar la rama que corresponda al despliegue.
4. Identificar el framework Next.js.
5. Configurar el monorepositorio y las rutas de trabajo.
6. Verificar que las dependencias workspace puedan resolverse.
7. Configurar las variables de entorno.
8. Ejecutar el despliegue.

### 8.2 Configuración del monorepositorio

El directorio de aplicación es:

```text
apps/materio-dashboard
```

El proyecto utiliza paquetes compartidos ubicados en:

```text
packages/
```

En Vercel, comprobar que la configuración de Root Directory y el proceso de instalación incluyan correctamente las dependencias del monorepositorio.

Comandos utilizados por la aplicación:

```shell
pnpm install --frozen-lockfile
pnpm --filter aux-system-uatf-frontend build
```

La forma exacta de introducirlos en la configuración de Vercel depende de si el directorio raíz del proyecto es la raíz del repositorio o la subcarpeta del frontend.

No copiar los comandos literalmente a un directorio de trabajo distinto sin verificar primero sus rutas.

### 8.3 Variables principales del frontend

| Variable | Exposición | Propósito |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Pública | Origen público del frontend |
| `NEXT_PUBLIC_API_URL` | Pública | Origen público del backend |
| `NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN` | Pública | Origen HTTPS confiable para la recepción QR |
| `AUTH_PUBLIC_ORIGIN` | Privada del servidor | Origen público validado para autenticación |
| `AUTH_API_ORIGIN` | Privada del servidor | Origen del backend accesible desde Next.js |
| `AUTH_TRANSPORT_KEY` | Privada del servidor | Clave compartida con NestJS |
| `PASSWORD_RECOVERY_CLIENT_IP_HEADER` | Privada del servidor | Configuración opcional de encabezado confiable |

Para la lista completa:

```text
apps/materio-dashboard/.env.example
```

### 8.4 Diferencia entre variables públicas y privadas

En Next.js, las variables que comienzan con:

```text
NEXT_PUBLIC_
```

pueden quedar expuestas en el código que recibe el navegador.

Por tanto:

- No almacenar JWT secrets en variables públicas.
- No exponer `AUTH_TRANSPORT_KEY`.
- No exponer credenciales de Redis, PostgreSQL, correo o almacenamiento.
- Configurar los orígenes públicos antes de compilar.
- Reconstruir y desplegar cuando cambien valores públicos incorporados al bundle.

> [!IMPORTANT]
> La variable `NEXT_PUBLIC_API_URL` representa el origen de la API. Según la configuración del frontend documentada en el repositorio, el código añade `/api`, por lo que no debe duplicarse ese segmento sin verificar el comportamiento de la aplicación.

### 8.5 Autenticación entre frontend y backend

La aplicación utiliza handlers de Next.js para operaciones de autenticación:

```text
/api/auth/login
/api/auth/refresh
/api/auth/logout
```

La comunicación entre Next.js y NestJS requiere la clave privada compartida `AUTH_TRANSPORT_KEY`.

Debe comprobarse:

1. Que ambos servicios utilicen exactamente la misma clave.
2. Que los orígenes estén configurados correctamente.
3. Que el tráfico público utilice HTTPS.
4. Que las cookies se transmitan con los atributos de seguridad esperados.
5. Que el login, refresh y logout funcionen después del despliegue.

### 8.6 Asistencia por QR

La recepción de asistencia QR utiliza una ruta del frontend:

```text
/attendance/qr
```

La configuración debe proporcionar un origen público HTTPS accesible desde teléfonos.

Variable:

```text
NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN
```

Si no se configura correctamente, la presentación del QR puede quedar indisponible.

No utilizar `localhost` como origen para códigos QR que deban abrirse desde teléfonos externos.

### 8.7 Verificar el frontend

Después del despliegue:

- Abrir la aplicación mediante su dominio HTTPS.
- Comprobar login.
- Comprobar navegación.
- Verificar acceso a materias según roles.
- Consultar calificaciones y asistencias con usuarios de prueba autorizados.
- Confirmar que no aparecen errores de comunicación con la API.
- Comprobar funcionamiento en móvil y escritorio.

---

## 9. Configurar asistencia por geolocalización y QR

Estas funcionalidades requieren condiciones adicionales a un despliegue HTTP convencional.

### 9.1 Geolocalización

Para funcionar correctamente:

- El navegador debe permitir acceso a la ubicación.
- La aplicación debe utilizar un contexto seguro, normalmente HTTPS.
- El usuario debe contar con una sesión válida.
- Debe existir una sesión de asistencia elegible.
- La precisión reportada debe cumplir las reglas configuradas.
- La ubicación debe encontrarse dentro de los límites autorizados cuando corresponda.

Un rechazo por precisión o distancia no implica necesariamente un error de infraestructura.

### 9.2 QR

El backend necesita configuración privada para emitir y verificar tokens QR:

```text
ATTENDANCE_QR_ACTIVE_KID
ATTENDANCE_QR_KEYS_JSON
```

Estas variables deben configurarse exclusivamente en el servicio NestJS que las requiere.

Los valores de las claves deben cumplir el formato y longitud exigidos por el código.

No reutilizar secretos JWT como claves QR.

### 9.3 Modo combinado

Cuando se utiliza asistencia combinada QR + geolocalización, deben cumplirse conjuntamente los requisitos de ambas modalidades.

La lectura del QR no debe utilizarse para eludir las validaciones de ubicación.

### 9.4 Redis y disponibilidad

Algunos controles de asistencia dependen de Redis.

Si la conexión falla, el backend puede rechazar temporalmente determinadas operaciones en lugar de permitir registros sin sus controles correspondientes.

Por ello, verificar Redis es parte del procedimiento de publicación de estas funciones.

---

## 10. Variables de entorno por servicio

Las siguientes tablas resumen la distribución de las principales variables. No sustituyen los archivos `.env.example`.

### 10.1 Backend — Render

| Categoría | Variables |
| :--- | :--- |
| Aplicación | `NODE_ENV`, `PORT`, `FRONTEND_URL` |
| PostgreSQL | `DATABASE_URL` |
| Redis | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` |
| JWT | `JWT_ACCESS_SECRET`, `JWT_ACCESS_REFRESH`, `JWT_ACCESS_SECRET_EXPIRES_IN`, `JWT_ACCESS_REFRESH_EXPIRES_IN` |
| Sesiones | `AUTH_SESSION_TTL`, `AUTH_REMEMBERED_SESSION_TTL` |
| Transporte | `AUTH_TRANSPORT_KEY` |
| Recuperación | `PASSWORD_RECOVERY_HMAC_KEY`, `PASSWORD_RECOVERY_TRUST_CLIENT_IP` |
| QR | `ATTENDANCE_QR_ACTIVE_KID`, `ATTENDANCE_QR_KEYS_JSON` |
| Correo | `MAIL_PROVIDER`, `MAIL_FROM`, `MAIL_API_KEY`, SMTP cuando corresponda |
| Almacenamiento | Variables S3 y bucket |
| Limpieza | `ATTENDANCE_AUTHORIZATION_CLEANUP_ENABLED`, cuando corresponda |

### 10.2 Worker

| Categoría | Variables |
| :--- | :--- |
| Aplicación | `NODE_ENV` |
| PostgreSQL | `DATABASE_URL` |
| Redis | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` |
| Importaciones | `BULK_USER_IMPORT_BATCH_SIZE`, `BULK_USER_IMPORT_BCRYPT_CONCURRENCY`, `BULK_USER_IMPORT_JOB_CONCURRENCY` |
| Procesos adicionales | Variables específicas de tareas habilitadas |

### 10.3 Frontend — Vercel

| Categoría | Variables |
| :--- | :--- |
| Aplicación | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL` |
| Autenticación | `AUTH_PUBLIC_ORIGIN`, `AUTH_API_ORIGIN`, `AUTH_TRANSPORT_KEY` |
| QR | `NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN` |
| Recuperación | `PASSWORD_RECOVERY_CLIENT_IP_HEADER`, si procede |
| Configuración visual | Variables adicionales descritas en `.env.example` |

### 10.4 Reglas de seguridad

- Los secretos deben almacenarse en los administradores de variables de cada proveedor.
- No subir archivos `.env` reales.
- No incluir secretos en parámetros de compilación pública.
- Evitar registrar credenciales en logs.
- Utilizar valores diferentes entre desarrollo y producción.
- Mantener sincronizados los secretos compartidos que deban coincidir.
- No reutilizar claves entre mecanismos criptográficos diferentes.

---

## 11. CI/CD y sincronización GitHub–GitLab

### 11.1 GitHub Actions

El proyecto contiene un workflow principal de CI y release.

Las verificaciones incluyen:

```text
Lint
  ↓
Tests
  ↓
Build
  ↓
Semantic Release (main)
```

La publicación de versiones permanece centralizada en GitHub.

### 11.2 GitLab CI/CD

GitLab utiliza el archivo:

```text
.gitlab-ci.yml
```

Las etapas definidas son:

```text
quality
build
```

La primera ejecuta lint y pruebas; la segunda realiza la compilación.

### 11.3 Sincronización automática

El workflow:

```text
.github/workflows/gitlab-mirror.yml
```

sincroniza las ramas:

```text
main
dev
test
```

y las etiquetas disponibles desde GitHub hacia GitLab.

Necesita un secreto de GitHub Actions llamado:

```text
GITLAB_TOKEN
```

El token debe tener permisos de escritura adecuados para el proyecto de GitLab.

### 11.4 Recomendaciones

- Realizar cambios en GitHub.
- Mantener GitLab como espejo de las ramas sincronizadas.
- Evitar commits exclusivos directamente en GitLab.
- Gestionar los releases desde una única plataforma.
- Comprobar el estado de GitHub Actions y GitLab CI después de una integración importante.

---

## 12. Procedimiento de actualización

Una actualización debe ejecutarse de forma controlada para mantener compatibilidad entre frontend, backend, worker y base de datos.

### 12.1 Antes de publicar

- Revisar los commits incluidos.
- Confirmar el estado de las pruebas.
- Revisar variables nuevas o modificadas.
- Identificar migraciones.
- Confirmar compatibilidad con la base actual.
- Preparar una estrategia de recuperación.
- Revisar cambios que afecten procesos asíncronos.

### 12.2 Publicación recomendada

1. Integrar los cambios mediante el flujo de ramas del proyecto.
2. Verificar CI.
3. Validar cambios de esquema y migraciones pendientes.
4. Aplicar el orden de actualización adecuado para código y base de datos.
5. Publicar o actualizar el backend.
6. Actualizar el worker cuando el cambio lo requiera.
7. Publicar el frontend con las variables correctas.
8. Verificar las operaciones críticas.
9. Comprobar que GitLab reciba el historial sincronizado.

El orden de publicación puede variar según la compatibilidad de cada versión.

### 12.3 Recuperación

Si una publicación falla:

1. Revisar logs y detectar el servicio afectado.
2. Identificar la última versión funcional.
3. Determinar si la versión anterior sigue siendo compatible con el esquema actual.
4. Revertir la aplicación mediante el mecanismo del proveedor, cuando corresponda.
5. Restaurar datos únicamente si existe una justificación y un procedimiento validado.
6. Verificar los servicios después de recuperar la versión.

> [!CAUTION]
> Revertir el código no revierte automáticamente las migraciones de la base de datos. Algunas migraciones son irreversibles o requieren un procedimiento específico de recuperación.

---

## 13. Checklist posterior al despliegue

Completar esta lista antes de dar una versión por validada.

### Infraestructura

- [ ] Frontend publicado mediante HTTPS.
- [ ] Backend accesible mediante HTTPS.
- [ ] Conexión a Neon correcta.
- [ ] Conexión a Redis correcta.
- [ ] Worker activo.
- [ ] Variables de entorno revisadas.
- [ ] Migraciones verificadas.

### Autenticación y autorización

- [ ] Inicio de sesión funcional.
- [ ] Refresh de sesión funcional.
- [ ] Cierre de sesión funcional.
- [ ] Recuperación de contraseña funcional, si está habilitada.
- [ ] Permisos y ámbitos académicos comprobados.
- [ ] Rutas administrativas protegidas.

### Funcionalidades académicas

- [ ] Consulta de materias.
- [ ] Gestión o consulta de calificaciones según rol.
- [ ] Registro de asistencia.
- [ ] Generación y lectura de QR.
- [ ] Validaciones de geolocalización.
- [ ] Procesamiento de importación pequeña.
- [ ] Generación y descarga de informes.
- [ ] Consulta autorizada de auditoría.

### Integraciones

- [ ] Envío de correos comprobado.
- [ ] Lectura y escritura de archivos comprobadas, cuando corresponda.
- [ ] Sin errores críticos en logs.
- [ ] CI/CD ejecutado correctamente.
- [ ] Sincronización GitHub–GitLab comprobada.

---

## 14. Problemas frecuentes

| Problema | Posible causa | Verificación |
| :--- | :--- | :--- |
| El frontend no conecta con la API | Origen de API incorrecto | Revisar `NEXT_PUBLIC_API_URL`, despliegue y HTTPS |
| Error de login | Variables de autenticación inconsistentes | Revisar `AUTH_TRANSPORT_KEY` y orígenes |
| Error de base de datos | Cadena de conexión o red | Revisar `DATABASE_URL` y configuración de Neon |
| Importaciones pendientes | Worker inactivo o Redis inaccesible | Revisar logs y conexiones |
| Error 503 en asistencia | Redis o dependencia crítica no disponible | Revisar conectividad y logs de NestJS |
| No se presenta el QR | Origen o claves QR inválidos | Revisar variables públicas y privadas de QR |
| Geolocalización rechazada | Permiso, precisión, distancia o sesión | Revisar evidencia de ubicación y reglas |
| Error PostgreSQL `42703` | Esquema desactualizado respecto al código | Revisar migraciones pendientes |
| GitLab rechaza sincronización | Historial divergente, permisos o rama protegida | Revisar token y diferencias entre ramas |
| Cambio de variable pública sin efecto | Bundle Next.js no reconstruido | Ejecutar nuevo despliegue |
| Worker termina al iniciar | Comando o artefacto compilado incorrecto | Revisar `dist-worker` y logs |

---

## 15. Seguridad y mantenimiento

Para operar el sistema de forma responsable:

1. Mantener credenciales y secretos fuera de Git.
2. Aplicar el principio de mínimo privilegio.
3. Separar los entornos de desarrollo, pruebas y producción.
4. Actualizar dependencias mediante cambios revisados.
5. Revisar logs sin exponer información sensible.
6. Mantener un procedimiento de respaldo y recuperación de la base de datos.
7. Verificar la disponibilidad del worker y Redis.
8. Revisar periódicamente las variables y mecanismos de autenticación.
9. No ejecutar pruebas destructivas en producción.
10. Documentar los cambios de infraestructura y despliegue que afecten a la operación.

---

## 16. Referencias internas

| Documento | Contenido |
| :--- | :--- |
| [README principal](../README.md) | Descripción general y desarrollo local |
| [Backend](../apps/backend-nest/README.md) | API, autenticación, migraciones y worker |
| [Frontend](../apps/materio-dashboard/README.md) | Interfaz y configuración Next.js |
| [Variables backend](../apps/backend-nest/.env.example) | Plantilla NestJS |
| [Variables frontend](../apps/materio-dashboard/.env.example) | Plantilla Next.js |
| [Docker Compose](../docker-compose.yml) | Servicios para desarrollo local |
| [GitLab CI/CD](../.gitlab-ci.yml) | Pipeline de GitLab |
| [Mirror GitHub–GitLab](../.github/workflows/gitlab-mirror.yml) | Sincronización de repositorios |

---

**SIGAD UATF — Guía técnica de despliegue y operación**

Universidad Autónoma Tomás Frías · Ingeniería de Sistemas