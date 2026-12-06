# GRADE-CONFIG-1

## Diagnóstico previo

`GradeItem` es el catálogo institucional. El seed ya contiene Laboratorio y el auxiliar usa una lista de nombres permitidos. `GradeSchemeDetail` vincula cada tipo con un esquema, con porcentaje, orden y estado de archivo. `Activity` es la evaluación concreta. `Grade` conserva la nota por matrícula estudiantil y criterio, con una actividad opcional. La matrícula identifica usuario, curso (incluye paralelo) y semestre. El esquema del auxiliar pertenece a su propia matrícula.

El promedio del criterio divide la suma de notas entre las actividades activas. Las faltantes cuentan como cero. Sin actividades se usa la nota directa. Asistencias tiene cálculo propio. El resumen SQL agrupa notas y actividades, y la vista estudiantil usa el paquete compartido para reproducir el cálculo.

La edición del esquema bloquea filas y audita cambios. El retiro de criterios con datos exige desactivación explícita. Las escrituras de actividades e importaciones se coordinan por curso. Los borradores de informe guardan campos editables con versión. Las descargas derivan datos académicos del contexto vigente. Rotulado y carta usan identidad. DSA usa resumen de criterios y clases. El informe final incluye un detalle específico de prácticas y asistencia. ZIP usa los mismos mapeos que las descargas individuales.

TOUR-2 usa el diálogo del esquema y TOUR-3 usa las pantallas de notas y asistencia. Los controles de escritura de las guías se deben conservar.

## Diseño

El catálogo existente se amplía con alcance de curso y semestre. La actividad mantiene sus notas y tiene controles independientes de promedio e informe. El porcentaje sigue perteneciendo al criterio. Los datos históricos reciben valores compatibles.
