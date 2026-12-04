# REPORT-5-UI-FIX — Medios dinámicos y revisión DSA

## Información complementaria

Los medios de comunicación y las plataformas de aprendizaje se guardan en `AcademicReportDraft.data.fields` como listas opcionales independientes (`communicationMedia` y `learningPlatforms`). Cada fila tiene un identificador local estable, nombre y enlace HTTPS. Las listas empiezan vacías; agregar o eliminar filas participa en el mismo PATCH, autoguardado, guardado unificado y control de versión del borrador.

Las filas se muestran en una sola línea en escritorio y apiladas en móvil. Una fila requiere nombre y enlace válidos antes de persistir. Un error de guardado conserva el valor local; al editarlo de nuevo se reintenta el autoguardado.

Para compatibilidad, un valor anterior con el formato inequívoco `Nombre: https://...` se presenta como una fila. Un valor antiguo que no se puede separar se conserva y se muestra como advertencia para revisión. Los campos heredados no se eliminan; cuando existe una lista nueva, esta prevalece al preparar el documento.

El Informe Final presenta cada elemento como `Nombre: enlace`, uno por línea, bajo los marcadores de comunicación y plataforma existentes. Una lista vacía no genera contenido inventado. No se crea una tabla ni una migración nueva.

## Revisión del Informe DSA

La pantalla utiliza la misma presentación para el DSA y el Informe Final. Cada bloque aparece únicamente si el contrato del documento contiene verificaciones con estado `missing`; cada faltante se presenta como Chip de error. Se excluyen verificaciones completas, opcionales y no disponibles. El bloque desaparece al dejar de existir faltantes obligatorios. Los estados y reglas de generación backend permanecen intactos.

## Verificación

Las pruebas cubren las listas vacías, varios registros, conversión y preservación de valores heredados, validación de URL HTTPS, persistencia y formato de salida DOCX, además del filtro de advertencias DSA. Los resultados de los comandos de calidad ejecutados se registran en la entrega de esta tarea.
