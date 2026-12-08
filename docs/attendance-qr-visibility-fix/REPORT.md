# QR y visibilidad de sesiones combinadas

Fecha: 07/12/2026. Rama: `dev`.

## 1. Auditoría y causas comprobadas

Se leyó íntegramente AGENTS.md y se buscaron instrucciones adicionales: no se encontraron otros AGENTS.md aplicables. Se revisaron rama y estado de Git. Había numerosos cambios previos de calificaciones, reportes, interfaz y archivos temporales eliminados. Se preservan; no se cambió el índice, no se restauraron archivos ni se modificaron datos académicos.

### BUG-01

`attendanceQrOrigin()` aceptaba exclusivamente `NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN`. Si esa variable no estaba incluida en el build o era rechazada por el validador, devolvía null. El diálogo mostraba exactamente el aviso reportado y llamaba al hook con `enabled: false`: en ese caso ni siquiera se solicitaba el token al backend. Tener configurado `NEXT_PUBLIC_APP_URL` no bastaba.

La lectura directa `process.env.NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN` es compatible con el reemplazo estático de Next.js. No se encontró un error de lectura dinámica de variables. El repositorio no permite comprobar qué valor quedó incorporado en el despliegue de Vercel reportado: no se inspeccionaron su dashboard ni el bundle servido en producción. Por tanto, no se afirma que allí falte la variable ni que tenga un valor concreto.

Además, el hook trataba QR_NOT_AVAILABLE como indisponibilidad definitiva incluso ante HTTP 503 por configuración del servicio, invocando el callback que podía retirar la presentación y ocultar el error. Ese manejo se corrigió.

### BUG-02

`AttendancesService.getOwnEligibleSessions()` filtraba SQL exclusivamente por GEOLOCATION. Su DTO no incluía modo. La UI y el hook GPS asumían que cualquier sesión listada admitía autorregistro geográfico directo. El frontend también mostraba solamente la primera sesión programada, pudiendo ocultar otra elegible. Estos son defectos comprobados en código, independientes de variables de entorno.

## 2. Correcciones y archivos

### Configuración y presentación QR

- `apps/materio-dashboard/src/configs/attendanceQr.ts`: prioridad para la variable dedicada; si está ausente/vacía, admite la URL explícitamente configurada por el administrador en NEXT_PUBLIC_APP_URL. Ambas pasan el mismo validador. Una variable dedicada no vacía pero inválida bloquea, sin recurrir a la otra.
- `apps/materio-dashboard/src/views/attendance/AttendanceQrPresentationDialog.tsx`: muestra el destino público seleccionado y un aviso de configuración accionable cuando no existe uno válido.
- `apps/materio-dashboard/src/hooks/attendances/useAttendanceQr.ts`: ante un 503 QR_NOT_AVAILABLE retira el QR, conserva el diálogo/error y permite reintentar explícitamente. No simula cierre de sesión ni repite automáticamente solicitudes fallidas.
- `apps/materio-dashboard/src/utils/attendance-qr.ts`: mensaje comprensible para indisponibilidad 503, sin revelar detalles internos.
- `.env.example` de ambas aplicaciones: documentan el origen, momento del build, alcance y carácter privado de las claves.

Se mantienen HTTPS, origen sin path/query/fragmento, ausencia de credenciales y rechazo de IPs, localhost y nombres locales/internos. No se deduce una URL desde `window.location`, Host, Referer, headers, VERCEL_URL ni dominios inventados. El destino alternativo es configuración explícita del proyecto y queda visible en la presentación. Esto no sustituye la verificación operativa de DNS, propiedad del dominio y acceso desde teléfonos.

No se modificaron el formato q1, firma HMAC, generación SVG local, fragmento del enlace, rotación de 30 segundos, gracia backend de 5 segundos, contador, fullscreen ni cancelación de peticiones. El endpoint y cliente Axios existentes se conservan.

### Listado y separación de modalidades

- `apps/backend-nest/src/services/attendances/attendances.service.ts`: se amplía solo el filtro del listado propio a GEOLOCATION, QR y GEOLOCATION_QR; se devuelve `mode`. Se conservan matrícula STUDENT propia/activa, curso, semestre, auxiliar activo, apertura efectiva, exclusión de cerradas/canceladas, horizonte de 24 horas, límite 20 y consulta exclusiva de marcas propias.
- `apps/backend-nest/src/dtos/attendances/student-attendance-session.dto.ts`: modo como campo permitido explícitamente. No se proyectan centro, radio, tokens ni otros estudiantes.
- `apps/materio-dashboard/src/interfaces/attendances/student-attendance.interface.ts`: modo opcional para compatibilidad con respuestas del backend anterior, que solo podía devolver GEOLOCATION.
- `apps/materio-dashboard/src/views/attendance/StudentAttendanceCheckIn.tsx`: muestra modalidad y todas las sesiones OPEN/SCHEDULED recibidas; QR/COMB abiertas indican escanear el QR; las programadas muestran su inicio y no permiten registro. No hay botón GPS convencional para QR/COMB.
- `apps/materio-dashboard/src/hooks/attendances/useStudentAttendanceCheckIn.ts`: rechaza QR/COMB antes de solicitar ubicación o realizar un POST GPS, incluso si se invoca directamente el callback.

No se modificaron controller, permisos, roles, autenticación ni endpoints de registro. El backend sigue rechazando QR/COMB por el endpoint GEO. El flujo existente de entrada QR descubre modo, valida desafío temporal combinado, solicita ubicación explícita y confirma con autorización; no se sustituye por un registro directo. La autorización combinada conserva su máximo de 90 segundos y su límite al cierre de sesión. Un QR no sustituye autenticación ni GPS.

### Ubicación

- `apps/materio-dashboard/src/utils/browser-geolocation.ts`: aviso explícito ante contexto inseguro antes de pedir coordenadas.
- `apps/materio-dashboard/src/utils/attendance-check-in.ts`: mensaje de HTTPS para ese caso.

Se mantienen una solicitud por acción explícita, high accuracy, timeout de 15 segundos y maximumAge cero. Coordenadas solo viven durante la operación, sin almacenamiento ni logs. Los errores de permiso denegado, posición no disponible y timeout mantienen sus mensajes diferenciados. El backend valida números finitos/rangos, accuracy frente al máximo y distancia Haversine frente al radio; no se aumentó ni relajó ningún límite.

## 3. Pruebas ejecutadas

### Backend

Nuevo `attendance-student-list-postgres.spec.ts`: PostgreSQL local desechable con datos sintéticos; comprueba los tres modos OPEN/SCHEDULED, ámbito académico/identidad, rechazo de GPS directo para QR/COMB, marca propia previa, y exclusión de borradores, canceladas y ventanas terminadas. No se conecta a la base de la aplicación. El helper prepara únicamente su clúster temporal y verifica su propiedad.

El conjunto con ese archivo, tokens QR, check-in GEO, contratos/gate COMB y descubrimiento QR pasó: **7 suites, 100 casos**. Se añadió después un caso explícito de ausencia de claves en `attendance-qr-token.service.spec.ts`; la suite de tokens se repitió con **35/35 aprobados**. Esos 35 incluyen casos ya contados en el conjunto anterior; no son 35 casos adicionales distintos.

Se comprueban claves ausentes/invalidas → 503, vigencia/gracia, modo, estado, precisión insuficiente, fuera del área, matrícula, marcas previas y restricciones combinadas. No se cambió el servicio criptográfico para hacer pasar pruebas.

### Frontend

Ejecución final: **15 archivos, 254 pruebas aprobadas**. Incluye:

- origen HTTPS válido/inválido/ausente; configuración explícita alternativa y fallo cerrado de la variable dedicada inválida;
- presentación, rotación, expiración, limpieza, COMB y recuperación explícita tras 503;
- modos QR/COMB visibles sin botón GPS; todas las próximas recibidas; marcas previas;
- hook GEO que no solicita ubicación para QR/COMB;
- flujo combinado existente, desafío, consentimiento GPS, confirmación, precisión/radio, caducidad, cierre y reintentos;
- navegador sin contexto seguro, permiso denegado, ubicación no disponible y timeout;
- contratos Axios de asistencia.

Pruebas modificadas: `src/configs/attendanceQr.test.ts`, `src/views/attendance/AttendanceQrPresentationDialog.test.tsx`, `src/views/attendance/StudentAttendanceCheckIn.test.tsx`, `src/hooks/attendances/useStudentAttendanceCheckIn.test.ts`, `src/hooks/attendances/useAttendanceQr.test.ts`. Nuevo archivo: `src/utils/browser-geolocation.test.ts`. Todas esas rutas pertenecen a `apps/materio-dashboard`.

No se ejecutaron suites completas de todas las aplicaciones; las cifras corresponden al alcance indicado.

### Calidad

Lint de ambas aplicaciones: aprobado. TypeScript backend y build backend: aprobados. Build frontend final: aprobado, con lint y tipos incorporados. La primera compilación frontend pasó código/tipos pero falló al reunir `/_document` generado; se repitió el build normal y terminó correctamente, sin cambiar fuentes ajenas para ocultar ese error. Prettier de los archivos afectados y `git diff --check`: aprobados. Se repitió también TypeScript frontend de forma independiente tras generar los tipos del build.

## 4. Configuración requerida

| Plataforma | Variable | Uso |
|---|---|---|
| Vercel frontend | NEXT_PUBLIC_ATTENDANCE_QR_ORIGIN | Recomendado: origen HTTPS público confiable de Next, sin path ni barra necesaria. Tiene prioridad. |
| Vercel frontend | NEXT_PUBLIC_APP_URL | Alternativa explícita si la dedicada está vacía. También debe ser origen HTTPS público válido. |
| Vercel frontend | NEXT_PUBLIC_API_URL | Origen HTTPS del backend que ya utiliza Axios; el cliente añade /api según la configuración existente. |
| Render backend | ATTENDANCE_QR_ACTIVE_KID | Identificador activo, coincidente con una entrada del mapa de claves. |
| Render backend | ATTENDANCE_QR_KEYS_JSON | Mapa privado de claves en Base64 canónico, 32–128 bytes decodificados, distintas de JWT; nunca NEXT_PUBLIC ni repositorio. |
| Render backend | FRONTEND_URL | Origen exacto del frontend autorizado por CORS, según el contrato existente. |
| Render backend | REDIS_HOST, REDIS_PORT, REDIS_PASSWORD si procede | Almacén compartido de rate limiting existente; no desactivar controles si falta. |

Las variables NEXT_PUBLIC se incorporan al bundle durante build. Se deben configurar para el entorno correcto de Vercel antes de generar el despliegue; cambiar un valor no actualiza un bundle ya servido. Se requiere un nuevo build/deployment autorizado. Las claves Nest se cargan al construir el servicio: después de configurarlas/cambiarlas en Render se requiere reinicio/redeploy autorizado. No se generan ni muestran claves aquí.

Referencias oficiales: [Next.js: variables públicas](https://nextjs.org/docs/messages/missing-env-value), [Next.js 14: despliegue](https://nextjs.org/docs/14/pages/building-your-application/deploying), [Vercel: gestión de variables](https://vercel.com/docs/environment-variables/managing-environment-variables). La lectura del constructor de Nest confirma el momento de carga de sus claves.

## 5. Validación manual de producción pendiente

1. Un administrador confirma dominio público real, HTTPS/certificado, ausencia de protección de preview que impida entrar al estudiante, variables del entorno Production y API/CORS correctos. No reutilizar un build con las variables antiguas.
2. Tras desplegar por el proceso autorizado, usar una sesión real de clase y auxiliar propietario con permiso attendance.qr.get. En OPEN, abrir presentación y verificar destino visible y GET /api/attendances/sessions/:id/qr exitoso. No registrar tokens en logs o capturas de diagnóstico compartidas. Ante 503, comprobar claves y Redis en servidor; no relajar autenticación.
3. Verificar SVG legible, renovación cada 30 segundos, contador, suspensión/reanudación, desconexión, retiro del QR vencido y cierre. SCHEDULED no emite QR operativo.
4. Con estudiante real autorizado, confirmar attendance.check-in para consultar sesiones y attendance.qr.check-in para el flujo QR, sin ejecutar seeds ni cambiar roles automáticamente. Consultar GET /api/attendances/student/my/:idEnrollment/sessions con su matrícula. Comprobar COMB OPEN y próximas SCHEDULED, ausencia de botón GPS y exclusión de otro curso/semestre.
5. En Android Chrome y Safari iOS, permitir ubicación precisa desde ajustes del sitio y dispositivo; probar escaneo → login si hace falta → contexto → desafío → acción GPS explícita → confirmación. Confirmar una sola marca, sin reusar la autorización tras el cierre ni duplicar al reintentar.
6. En pruebas de aula autorizadas, comprobar denegación, timeout, precisión insuficiente, ubicación fuera del radio, QR vencido, sesión terminada y marca previa. No insertar datos ficticios en producción para simular estos casos. Para errores de precisión, revisar recepción GPS/señal y configuración legítima del aula, sin ampliar límites automáticamente.
7. Comparar teléfono con escritorio: la ubicación del escritorio puede depender de Wi-Fi/red y reportar menor precisión. No se presupone que la accuracy reportada garantice presencia real ni que QR+GPS impida todo fraude.

## 6. Estado real y riesgos

**Corrección implementada** y pruebas automatizadas aprobadas. El listado y la separación de modalidades se verificaron además contra PostgreSQL aislado.

**Pendiente:** comprobar variables incorporadas en el bundle de Vercel actualmente desplegado, claves/Redis/CORS reales de Render, una sesión real autorizada y teléfonos físicos. No se tuvo acceso comprobado al despliegue ni se pidió introducir secretos. No se declara que los incidentes estén resueltos en producción.

El dominio configurado debe ser el dominio legítimo de la institución/proyecto. La validación sintáctica de una URL no prueba su propiedad, resolución pública ni disponibilidad desde una red móvil. Los despliegues con BASEPATH distinto de vacío requieren revisar el contrato de ruta, que actualmente permanece /attendance/qr bajo el origen, sin introducir una ruta arbitraria.

No se alteraron calificaciones, ponderaciones, marcas históricas, roles ni esquema de la aplicación. No se desplegó, no se hicieron commits/pushes, no se ejecutaron migraciones contra la aplicación ni se generaron secretos.
