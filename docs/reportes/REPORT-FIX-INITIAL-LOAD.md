# REPORT-FIX-INITIAL-LOAD

**Fecha:** 3 de diciembre de 2026  
**Rama:** `dev`  
**Estado:** diagnóstico parcial; causa del fallo observado por el usuario no reproducida.

## Auditoría

Se preservó el árbol de trabajo preexistente. La auditoría localizó el recorrido de carga:

1. La ruta `dashboard/enrollments/[idEnrollment]/reports` obtiene el identificador desde `useParams`.
2. `PermissionGate` mantiene la pantalla protegida mientras `AuthProvider` tiene `loading=true` y requiere `enrollment.get-students-by-enrollment` (o el rol `SUPERADMIN`).
3. `ReportPage` valida el identificador y solicita `GET /api/reports/contexts/:idEnrollment`.
4. Mientras espera, muestra el Skeleton «Cargando informe». Si el GET rechaza, muestra un error con «Reintentar»; el botón vuelve a ejecutar la consulta.

El cliente Axios tiene un timeout común de 10 segundos y renueva una vez una respuesta 401 para rutas privadas. El backend vuelve a comprobar titularidad y permiso en cada petición. `ReportsService.read` reúne los datos académicos, el borrador y las carreras, y vuelve a validar que la clave del contexto no haya cambiado durante la lectura. No se encontró una escritura de borrador en ese GET.

No se cambió código de aplicación: la evidencia disponible no identifica una diferencia entre la primera solicitud fallida del usuario y su reintento.

## Reproducción y evidencia

No se pudo observar una sesión autenticada real del usuario ni su primera respuesta fallida. El repositorio no incluye una traza de esa petición y no hay una sesión de la aplicación abierta en el navegador disponible para esta ejecución. Por tanto, quedan sin confirmar el endpoint exacto, estado HTTP, cuerpo, identidad/permisos efectivos y tiempo de respuesta del fallo original.

En el entorno sintético:

- La suite `reports-postgres.spec.ts`, con PostgreSQL temporal y usuario/JWT sintéticos, aprobó **7 pruebas**; una prueba de navegador se omitió en esa ejecución. La consulta inicial del contexto respondió satisfactoriamente.
- Al habilitar su recorrido de Edge, la pantalla obtuvo su contenido en la carga inicial y avanzó hasta una aserción posterior de posición sticky, donde la suite falló. La prueba no usa el formulario real de login ni valida la restauración real de sesión. No se conservaron cabeceras ni tiempos individuales de esa petición en la salida de la prueba.
- Las pruebas frontend existentes de `reports.service` y `useReportDraft` aprobaron **30/30**.
- Una primera ejecución de Vitest no pudo renombrar archivos temporales dentro del directorio temporal administrado por el entorno. Al dirigir sus temporales al espacio aislado del repositorio, las pruebas focalizadas pasaron.
- La primera ejecución de PostgreSQL fue bloqueada por permisos de `initdb`/loopback dentro del directorio temporal administrado. Al ejecutar el fixture local aislado con acceso a loopback, las 7 pruebas backend pasaron.

## Diferencia entre carga y reintento

| Dato solicitado                                 | Evidencia disponible                                                                         |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Primera petición fallida del usuario            | No disponible                                                                                |
| Reintento del usuario                           | No disponible                                                                                |
| GET sintético inicial                           | El flujo local llegó al contenido; el endpoint está cubierto por las pruebas HTTP de Reports |
| Identidad y permisos                            | Usuario auxiliar y permisos sintéticos en las pruebas; no equivalen a la sesión del usuario  |
| Tiempo y estado de los hooks del caso reportado | No disponibles                                                                               |

La carga de autenticación está protegida por `PermissionGate`; las pruebas locales no muestran que el GET de Reports se dispare antes de resolver ese estado. Esto descarta esa explicación en el flujo protegido probado, pero no demuestra por qué falló la sesión reportada.

## Limitaciones y siguiente dato necesario

No se ajustó el timeout, no se agregó un reintento automático, no se relajaron permisos y no se modificó el manejo de errores: cualquiera de esos cambios ocultaría o alteraría el síntoma sin una causa confirmada.

Para completar la corrección se necesita de la primera falla en DevTools: método y URL, estado HTTP, cuerpo de respuesta (si lo hay), duración, y texto exacto mostrado. Con esos datos se podrá comparar contra el reintento y corregir la capa responsable. No se usó NeonDB, no se ejecutaron migraciones remotas ni se desplegó.

**Veredicto: VALIDACIÓN INCOMPLETA.** La carga inicial sintética se observó funcionando; el defecto del usuario y su causa raíz no quedaron reproducidos ni demostrados, por lo que no se declara corregido.
