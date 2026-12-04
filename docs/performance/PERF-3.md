# PERF-3 — Validación de navegación de SIGAD UATF

**Rama:** `dev`  
**Fecha:** 3 de diciembre de 2026, America/La_Paz  
**Entorno:** producción local. Los perfiles de latencia son simulados.

## Objetivo y línea base

Validar el recorrido desde el inicio de sesión hasta una materia y sus subrutas. Se revisaron `AGENTS.md`, el estado del árbol de trabajo, los resultados de PERF-1 y PERF-2, los hooks de matrícula y calificaciones y las lecturas posteriores a las mutaciones. Los cambios de esas fases y los cambios locales ajenos se conservaron.

- **PERF-1:** el inicio y «Mis materias» comparten la solicitud en curso con alcance por usuario, sesión y permisos. La ruta conserva el layout, presenta skeletons y cancela lecturas al desmontarse.
- **PERF-2:** el auxiliar pasó de cuatro a tres solicitudes académicas y de 20 a 17 consultas SQL en su banco original. El estudiante pasó de 49,6 a 62,9 ms hasta el contenido completo en un banco aislado de React. Los números de esas fases son antecedentes. Esta prueba mide Next.js completo con validación real de sesión y el permiso de asistencia del estudiante.

## Entorno y método

- Windows, Node.js 24.14.1, Edge 158.0.4370.45 en modo headless y controlado por DevTools. Vista de medición de 1366 × 900 con DPR 1.
- Next.js 14.2.35 compilado con `pnpm --filter aux-system-uatf-frontend build` y servido mediante `pnpm --filter aux-system-uatf-frontend start`. Los orígenes de Next y de la API fueron HTTPS locales en `127.0.0.1:4475` y `127.0.0.1:4476`. El build incorporó la URL de prueba. Se usaron certificados efímeros de prueba.
- NestJS 11 local con los controladores y servicios reales de autenticación, matrículas, calificaciones, esquemas, asistencia, ítems y actividades, más los guards JWT y de permisos. Se montaron esos módulos para la prueba, con TypeORM y PostgreSQL 16.13 desechable verificado por el helper del repositorio. Redis y los servicios externos quedaron fuera de los recorridos.
- Datos sintéticos: tres materias de **20, 100 y 500 estudiantes**, grupos 1, 2 y 3, un semestre activo, 619 usuarios, 624 matrículas y criterios y notas de prueba. Las cuentas de prueba usan los permisos de los roles sembrados en el repositorio. Se inició sesión mediante el formulario y el transporte HTTPS de autenticación. La cuenta mixta se comprobó en una pasada funcional separada.
- Retraso fijo de **0, 100, 300 o 600 ms** antes de cada solicitud NestJS, salvo `OPTIONS`. Incluye las solicitudes de autenticación. «0» es loopback sin retraso adicional deliberado. No se limitó el ancho de banda, no se inyectó pérdida y los recursos del frontend no recibieron el retraso. Estos números representan demora agregada por solicitud, no RTT medido de una red.
- Cada perfil tuvo dos inicios con cookies y caché de navegador limpiadas, seguidos de nueve entradas por rol, tres por volumen. Se mantuvo la misma compilación, navegador y datos. De las nueve entradas por rol, cuatro fueron desde tarjetas y cinco desde el sidebar. El retorno al dashboard hizo parte del recorrido. La entrada a asistencia se observó una vez por perfil. Este muestreo permite comparar las navegaciones repetidas. Los tiempos de inicio y asistencia son indicativos por su muestra reducida.
- El cronómetro empezó en el envío del formulario o en el clic. «Visible» es la primera observación del encabezado, excepto en la subruta de asistencia, donde indica el cambio de URL. «Completo» es la presencia de tarjetas y menú, del esquema y tabla, de notas y asistencia inicial, o del encabezado de asistencia, respectivamente. Se consultó el DOM con DevTools en intervalos de unos 12 ms más el coste de la evaluación. Son tiempos de disponibilidad visual del DOM, no la duración de HTTP ni un timestamp de pintura.
- Se registraron solicitudes, cancelaciones, bytes codificados observados por CDP, respuestas HTTP y consultas emitidas por TypeORM en cada solicitud. Los totales HTTP contemplan preflight, navegación y recursos observados durante la ventana. Los totales SQL incluyen autenticación en el backend. El perfilador de commits de React no estuvo disponible en la compilación utilizada. Se registró el tiempo de scripting y layout global de Chromium como dos métricas distintas. Las peticiones pendientes pueden cruzar la ventana de la subruta.

## Resultado local

| Flujo             | Solicitudes HTTP |                      Tiempo visible |                      Tiempo completo | Resultado                                                                                                                                 |
| ----------------- | ---------------: | ----------------------------------: | -----------------------------------: | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio            |               19 |                            468,4 ms |                             604,8 ms | Una sola lectura de «Mis materias» por inicio. Muestra de dos inicios.                                                                    |
| Auxiliar          |                4 |                            102,0 ms |                             217,5 ms | Tres lecturas académicas y una de sesión. Esquema y resumen en paralelo.                                                                  |
| Estudiante        |                4 |                             84,5 ms |                             124,6 ms | Matrícula, notas, sesiones de asistencia y lectura de sesión. El encabezado precede a las notas.                                          |
| Sidebar a materia |                4 | Medianas por rol de 102,0 y 84,5 ms | Medianas por rol de 230,5 y 124,6 ms | Cinco selecciones por rol desde el menú. La subruta de asistencia dio 133,8 ms hasta la URL y 234,9 ms hasta su encabezado en una pasada. |

## Navegación con retraso inyectado

Valores en ms. Cada celda de auxiliar y estudiante resume nueve navegaciones. El intervalo es mínimo–máximo observado.

| Demora por API | Inicio visible / completo | Auxiliar visible / completo | Auxiliar, intervalo completo | Estudiante visible / completo | Estudiante, intervalo completo | Asistencia URL / encabezado |
| -------------: | ------------------------: | --------------------------: | ---------------------------: | ----------------------------: | -----------------------------: | --------------------------: |
|              0 |             468,4 / 604,8 |               102,0 / 217,5 |                  185,4–593,5 |                  84,5 / 124,6 |                    105,0–237,3 |               133,8 / 234,9 |
|            100 |             382,5 / 969,3 |               185,6 / 377,6 |                  357,6–539,1 |                 167,0 / 300,9 |                    293,3–427,2 |                97,4 / 283,8 |
|            300 |           598,0 / 2.188,9 |               384,7 / 784,5 |                  774,8–932,3 |                 364,9 / 706,5 |                    690,0–816,8 |                98,0 / 482,6 |
|            600 |           893,1 / 3.979,0 |             688,1 / 1.394,5 |              1.370,2–1.559,2 |               666,3 / 1.311,9 |                1.291,2–1.446,7 |                91,4 / 874,4 |

| Demora | Inicio HTTP / SQL / B | Auxiliar HTTP / SQL / B | Estudiante HTTP / SQL / B | Asistencia HTTP / SQL / B |
| -----: | --------------------: | ----------------------: | ------------------------: | ------------------------: |
|      0 |      19 / 25 / 56.351 |          4 / 23 / 2.551 |            4 / 14 / 1.898 |          15 / 32 / 91.101 |
|    100 |      22 / 25 / 56.596 |          4 / 23 / 2.551 |            4 / 14 / 1.898 |          15 / 19 / 90.815 |
|    300 |      22 / 25 / 56.596 |          7 / 23 / 2.551 |            7 / 14 / 1.898 |          16 / 19 / 90.244 |
|    600 |      22 / 25 / 56.596 |          7 / 23 / 2.551 |            8 / 14 / 1.898 |          14 / 19 / 90.244 |

Los bytes son las sumas codificadas observadas hasta el final de la ventana, con mediana por perfil. Las medianas de revalidaciones HTTP 304 fueron tres para auxiliar y dos para estudiante. Las revalidaciones siguieron ejecutando SQL en el servidor. Los valores de bytes de navegación caliente reflejan esa reutilización. En las 72 transiciones principales no se registraron errores de los endpoints académicos ni cancelaciones durante el recorrido ordenado. Las cancelaciones se ejercitaron por separado.

### Endpoints y renderizado

Medianas de duración en NestJS, incluyendo la demora inyectada. El tiempo de sesión `/api/auth/me` en materias se situó aproximadamente entre 12–20 ms en local y 614–615 ms con 600 ms inyectados.

| Demora | Lista inicial | Matrícula auxiliar | Esquema | Resumen | Matrícula estudiante | Notas propias | Sesiones de asistencia |
| -----: | ------------: | -----------------: | ------: | ------: | -------------------: | ------------: | ---------------------: |
|      0 |          27,6 |               19,8 |    25,8 |    32,8 |                 20,2 |          18,4 |                   14,6 |
|    100 |         116,7 |              119,5 |   123,6 |   134,1 |                117,5 |         116,1 |                  113,2 |
|    300 |         321,1 |              321,7 |   327,4 |   335,6 |                319,1 |         318,2 |                  314,7 |
|    600 |         615,5 |              619,8 |   620,8 |   628,5 |                618,5 |         619,3 |                  617,2 |

| Demora | Inicio scripting / layout | Auxiliar scripting / layout | Estudiante scripting / layout | Asistencia scripting / layout |
| -----: | ------------------------: | --------------------------: | ----------------------------: | ----------------------------: |
|      0 |              124,8 / 40,4 |                 124,9 / 9,4 |                    53,2 / 4,2 |                   112,1 / 8,3 |
|    100 |              101,6 / 33,2 |                  99,5 / 7,0 |                    45,4 / 6,1 |                    71,7 / 7,3 |
|    300 |              105,9 / 38,9 |                 103,9 / 7,8 |                   53,5 / 11,1 |                    75,8 / 6,0 |
|    600 |              121,6 / 37,9 |                 119,3 / 6,5 |                   52,4 / 18,7 |                    94,9 / 9,0 |

El máximo observado de desplazamiento de layout sin entrada reciente fue 0 en estas ventanas. El filtro deja fuera desplazamientos asociados a la interacción, así que es una señal parcial. Se comprobó el desbordamiento horizontal de la página y se dedicó una pasada adicional a tablet, móvil y temas.

### Efecto del volumen

Mediana de contenido completo en ms. Cada celda tiene tres observaciones. El resumen solicita la primera página y no renderiza los 500 estudiantes a la vez.

| Demora | Auxiliar 20 | Auxiliar 100 | Auxiliar 500 | Estudiante 20 | Estudiante 100 | Estudiante 500 |
| -----: | ----------: | -----------: | -----------: | ------------: | -------------: | -------------: |
|      0 |       217,5 |        211,1 |        230,5 |         116,9 |          126,7 |          124,6 |
|    100 |       378,9 |        377,6 |        377,5 |         298,2 |          301,7 |          295,9 |
|    300 |       787,7 |        784,5 |        777,6 |         716,1 |          711,5 |          703,9 |
|    600 |     1.394,5 |      1.381,2 |      1.418,9 |       1.318,1 |        1.311,9 |        1.306,6 |

## Hallazgos y decisión

1. **Estudiante.** `GET /grades/enrollment/:id` espera a que se confirme la matrícula, la existencia del esquema y el permiso de lectura. La matrícula mediana pasó de 20,2 a 618,5 ms entre los extremos. Tras completar su respuesta, el inicio de notas se observó unos 17–23 ms después. La brecha entre el encabezado y los datos completos creció de **38,7 a 646,1 ms**. Los cuatro perfiles muestran la amplificación por la dependencia secuencial. El intervalo de PERF-2 proviene de otro banco y no cuantifica esta diferencia. La lista en curso de «Mis materias» aporta identidad y rol de matrícula, pero su proyección actual carece del esquema y no conserva una confirmación persistente del detalle.
2. **Auxiliar.** La matrícula, el esquema y el resumen paginado fueron las únicas tres solicitudes académicas iniciales. Cero lecturas de notas propias y cero lecturas de catálogo en las entradas ordenadas. La separación mediana entre inicios de esquema y resumen fue de 5,2–7,4 ms. La tabla se solicitó una vez. Se contaron 20 consultas SQL académicas en el banco con sesión real, frente a las 17 de PERF-2 con una comprobación de sesión sustituida. El total de 23 incluye además `/auth/me`.
3. **Inicio.** La lista compartida salió una vez por inicio. En la traza lenta, después del login, dos lecturas de `/auth/me` recibieron 401, hubo una renovación y ambas se repitieron con 200. La sesión se recuperó automáticamente. Es una cadena adicional frente a la lectura de materias y merece un diagnóstico separado del arranque de identidad. La causa exacta de la duplicación no quedó aislada en esta fase.
4. **Decisión.** Se conservó el código de aplicación. La latencia de notas justifica evaluar una lectura conjunta de matrícula y notas bajo la misma autorización del backend o un arranque anticipado con una confirmación explícita vigente. Este banco no demuestra que una caché global ni un ajuste de índices sean necesarios. La cantidad de SQL se midió en NestJS. Quedó pendiente capturar planes `EXPLAIN ANALYZE` y tiempos aislados por sentencia.

## Regresión funcional y comprobaciones de seguridad

| Comprobación                         | Evidencia                                                                                                                                                                                                                                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estudiante, auxiliar y usuario mixto | Navegación con cuentas reales de las tres configuraciones. En la cuenta mixta se comprobaron notas en la matrícula de estudiante y cero lecturas propias de notas en la de auxiliar.                                                                                                           |
| Tarjetas, menú, grupos y subruta     | Tres materias y grupos. Navegación por tarjeta y sidebar, paso a asistencia y retorno al dashboard. La materia activa coincidió con la ruta en las transiciones de la matriz.                                                                                                                  |
| Respuestas fuera de orden            | A → B → C → A, con unos 950 ms adicionales en B. DevTools registró cancelación de las lecturas de B y C. Se mantuvo el mismo nodo del menú, el encabezado de A estuvo ausente mientras B mostraba el skeleton y A quedó activa al terminar.                                                    |
| Interacción y apariencia             | Vista de escritorio durante las mediciones. Tecla Enter desde el menú en tablet de 768 px y móvil de 390 px en modo oscuro. Recarga móvil en claro verificada. Ventanas emuladas en Edge headless.                                                                                             |
| Estados de inicio, carga y vacío     | Tarjetas y menú aparecieron tras una única lectura académica. Se observaron skeletons durante el cambio rápido y su desaparición al resolver. La vista de asistencia sin sesiones mostró su estado vacío. Las pruebas de inicio cubrieron la lista de materias vacía.                          |
| Fallos y reintentos                  | HTTP 403 y 500 inyectados, bloqueo de red de las notas y expiración del timeout de Axios con una demora de 11 s. En cada caso se visualizó el error, se reintentó desde la pantalla y se recuperó el contenido. Timeout y conexión usan un mensaje genérico.                                   |
| Acceso directo y recarga             | Una matrícula ajena devolvió 404 real en NestJS y generó cero lecturas de notas. Una matrícula propia conservó las notas al entrar por URL y recargar con la caché del navegador deshabilitada.                                                                                                |
| Caducidad, permisos y cierre         | La revocación real produjo 401 en sesión y renovación, con vuelta al login. El logout desde el menú llamó a NestJS devolviendo 201. Tras retirar los roles de la cuenta sintética e invalidar su sesión, se verificó la denegación del inicio de materias y del acceso directo.                |
| Esquema y catálogo                   | La primera apertura solicitó una vez el catálogo. Guardar un esquema con criterio «Prácticas» produjo PUT 200, una revalidación del resumen y el nombre persistido al volver a abrir. Una pasada preliminar usó un nombre de criterio fuera de los permitidos y se repitió con un dato válido. |
| Actividades                          | Edición desde el diálogo con PUT 200. Se observó una lectura de actividades, una del esquema y una del resumen después de guardar. El resumen respondió 304 porque el nombre editado no modifica el cálculo.                                                                                   |

El alcance por usuario, sesión y permisos del hook de PERF-1 se revisó también con las pruebas automatizadas de cambio de sesión y cancelación. No se evaluó una CDN ni se midió latencia de SQL fuera del loopback.

## Comprobaciones automatizadas

| Comprobación                   | Resultado                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend, pruebas focalizadas  | 7 archivos y 61 pruebas aprobadas. Ruta por rol, navegación rápida, menú, detalle, asistencia y sesión.                                                               |
| Frontend, suite completa       | 133 archivos y 1.072 pruebas aprobadas.                                                                                                                               |
| Backend, pruebas relacionadas  | 8 suites y 158 pruebas aprobadas. Incluyen matrículas propias, autorización, calificaciones, mutaciones del esquema y actividades, asistencia y renovación de sesión. |
| TypeScript y ESLint            | Aprobados.                                                                                                                                                            |
| Build y arranque de producción | Aprobados mediante los scripts `build` y `start` de la aplicación. El build generó 36 páginas estáticas y el navegador recorrió las rutas dinámicas.                  |
| Prettier global                | Señaló el archivo preexistente `apps/materio-dashboard/src/app/dashboard/enrollments/[idEnrollment]/attendance/page.tsx`. Se preservó su contenido local.             |
| `git diff --check`             | Aprobado.                                                                                                                                                             |

## Limitaciones, recomendaciones y veredicto

- La ejecución principal es local con software de producción. Las mediciones representan únicamente el entorno local. El perfilado por commits de React y una comparación en un despliegue representativo quedaron pendientes.
- Los tamaños representan un escenario sintético con un criterio principal y primera página de tabla. Conviene ampliar muestras de inicio y subruta y repetir con esquemas con más criterios si se va a fijar un objetivo de rendimiento.
- La mejora prioritaria siguiente es confirmar, mediante una prueba pareada, cuánto puede reducirse la espera de las notas sin adelantar peticiones de matrículas sin confirmar. El segundo punto es aislar la recuperación duplicada de identidad que se observó tras el inicio de sesión.
- **Veredicto: VALIDADO CON OBSERVACIONES.** La navegación presenta datos generales antes de terminar las lecturas y conserva las reducciones de PERF-1 y PERF-2. La espera de notas bajo latencia y la secuencia de sesión al iniciar son observaciones medibles. Las pruebas usaron exclusivamente servicios locales y datos sintéticos. El trabajo quedó sin despliegue, commits ni pushes, y sin acceso a NeonDB.

## Apéndice — muestras de contenido completo

Tiempos de DOM en ms en orden de ejecución. En las materias se alternaron 20, 100 y 500 estudiantes en cada ronda.

| Retraso | Inicio          | Auxiliar                                                                       | Estudiante                                                                     | Asistencia |
| ------: | --------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------- |
|       0 | 757,5 · 452,2   | 593,5 · 311,5 · 230,5 · 185,4 · 211,1 · 233,5 · 217,5 · 207,6 · 200,0          | 237,3 · 126,7 · 126,3 · 116,9 · 121,7 · 124,6 · 105,0 · 139,4 · 109,2          | 234,9      |
|     100 | 954,6 · 984,1   | 539,1 · 397,9 · 379,3 · 357,6 · 376,9 · 377,5 · 378,9 · 377,6 · 375,0          | 427,2 · 324,7 · 309,5 · 298,2 · 300,9 · 295,9 · 298,0 · 301,7 · 293,3          | 283,8      |
|     300 | 2190,8 · 2187,0 | 932,3 · 784,5 · 794,2 · 776,6 · 801,4 · 777,6 · 787,7 · 777,3 · 774,8          | 816,8 · 724,8 · 706,5 · 697,2 · 711,5 · 703,9 · 716,1 · 701,1 · 690,0          | 482,6      |
|     600 | 3975,2 · 3982,9 | 1559,2 · 1444,7 · 1418,9 · 1389,1 · 1370,2 · 1372,0 · 1394,5 · 1381,2 · 1497,5 | 1446,7 · 1311,9 · 1306,6 · 1291,2 · 1302,1 · 1312,1 · 1318,1 · 1325,0 · 1299,1 | 874,4      |
