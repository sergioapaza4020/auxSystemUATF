# Fotografías privadas de perfil

## Configuración

En Neon Console, selecciona la rama de PostgreSQL que usa el entorno y abre Object Storage. Comprueba que `profile-pictures` existe y que su nivel de acceso es **Private**. Neon asocia los buckets y las credenciales a una rama. Utiliza el endpoint HTTPS y la región que muestra esa rama. El nivel de acceso del bucket se fija al crearlo. [Buckets](https://neon.com/docs/storage/buckets)

Configura estas variables en el backend local o como secretos del servicio NestJS en Render. Usa Node.js 24, como en el Dockerfile y CI. El frontend utiliza su URL de API existente.

| Variable | Valor |
| --- | --- |
| `AWS_ENDPOINT_URL_S3` | Endpoint HTTPS de almacenamiento de la rama |
| `AWS_REGION` | Región indicada por Neon |
| `AWS_ACCESS_KEY_ID` | Access key de esa rama |
| `AWS_SECRET_ACCESS_KEY` | Secret key de esa rama |
| `AVATAR_STORAGE_BUCKET` | `profile-pictures` |

Las credenciales necesitan `storage:read` y `storage:write`. Para rotarlas, prepara una credencial con los mismos scopes en la rama correcta, actualiza el backend, verifica lectura y escritura en un entorno de prueba y revoca la anterior desde Neon. El SDK usa direccionamiento por ruta. Al inicializarse, compara la ACL con una consulta anónima de diagnóstico y rechaza configuraciones que no superan ambas comprobaciones. El nivel **Private** se verifica en Neon Console. [Credenciales por rama](https://neon.com/docs/storage/authentication) · [Compatibilidad S3](https://neon.com/docs/storage/s3-compatibility)

## API y pruebas

- `PUT /api/users/me/avatar?expectedSession=...` recibe un multipart con el campo `file`. Admite JPEG, PNG y WebP de hasta 2 MiB y 4096 × 4096 píxeles. Guarda una copia WebP de 256 × 256.
- `GET /api/users/me/avatar` devuelve la fotografía del solicitante. `GET /api/users/id/:idUser/avatar` aplica el mismo permiso que la consulta del perfil por ID. Ambas rutas requieren Bearer JWT vigente. En un entorno aislado, comprueba también el `401` sin token, el `403` sin permiso para leer perfiles ajenos y el `404` cuando no hay foto.
- `DELETE /api/users/me/avatar?expectedSession=...` retira la foto del titular y es idempotente. Las escrituras usan el ID de la cuenta del JWT. `expectedSession` liga la petición del navegador a esa sesión.

Prueba el flujo desde **Configuración de cuenta → Cambiar foto** con dos imágenes distintas. Comprueba el cambio en el menú del usuario y después usa **Quitar foto**. Desde una segunda sesión con permiso de lectura, abre el detalle del usuario en la administración. Las pruebas locales pueden utilizar PostgreSQL aislado y el adaptador S3 simulado.

## Persistencia y recuperación

Se reutiliza la columna nullable `users.avatar`. El despliegue de esta funcionalidad no requiere aplicar una migración. Solo se admiten claves internas del usuario con el formato gestionado. Las referencias históricas de otro formato se muestran como avatar predeterminado.

Ante una imagen faltante, comprueba que el endpoint y la base corresponden a la misma rama. El titular puede subir la imagen de nuevo. El evento interno `avatar_cleanup_pending` identifica un objeto cuya limpieza quedó pendiente. Antes de eliminarlo en la misma rama, verifica que ninguna fila de `users`, incluidas las borradas lógicamente, conserve esa clave. Mantén estos registros dentro de la operación del backend. En Neon, S3 elimina de forma lógica en la rama actual. [Operaciones de objetos](https://neon.com/docs/storage/objects)
