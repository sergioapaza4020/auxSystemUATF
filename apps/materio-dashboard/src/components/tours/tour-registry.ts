import type { DriveStep } from 'driver.js';

type TourStep = {
  targets?: readonly string[];
  title: string;
  repeatedTarget?: boolean;
  description: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
};

type TourDefinition = {
  version: number;
  route: RegExp;
  requiredTarget: string;
  steps: readonly TourStep[];
};

const enrollmentOverview = /^\/dashboard\/enrollments\/\d+\/?$/;

export const tours = {
  home: {
    version: 1,
    route: /^\/dashboard\/?$/,
    requiredTarget: 'home-heading',
    steps: [
      {
        title: 'Bienvenido a SIGAD UATF',
        description: 'Conoce dónde encontrar tus materias y las herramientas principales de esta pantalla.',
      },
      {
        targets: ['home-heading'],
        title: 'Tu pantalla principal',
        description: 'Aquí puedes ver un resumen de las materias en las que participas.',
        side: 'bottom',
      },
      {
        targets: ['home-sidebar', 'home-menu-toggle'],
        title: 'Menú de navegación',
        description: 'Usa el menú lateral para acceder a las secciones disponibles para tu cuenta.',
        side: 'right',
      },
      {
        targets: ['home-my-subjects'],
        title: 'Mis materias',
        description: 'Aquí se muestran las materias en las que participas como estudiante o auxiliar.',
        side: 'bottom',
      },
      {
        targets: ['home-subject-card'],
        title: 'Tarjetas de materias',
        description: 'Selecciona una tarjeta para abrir la materia y consultar sus secciones.',
        side: 'bottom',
      },
      {
        targets: ['home-profile'],
        title: 'Tu perfil',
        description: 'Desde este control puedes abrir las opciones de tu cuenta.',
        side: 'bottom',
      },
      {
        targets: ['screen-help'],
        title: 'Ayuda de esta pantalla',
        description: 'Puedes volver a iniciar esta guía desde Ayuda cuando quieras.',
        side: 'bottom',
      },
    ],
  },
  'student-course': {
    version: 1,
    route: enrollmentOverview,
    requiredTarget: 'student-course-heading',
    steps: [
      {
        targets: ['student-course-heading'],
        title: 'Información de la materia',
        description: 'En este encabezado puedes consultar el nombre, el grupo y los datos de la matrícula.',
        side: 'bottom',
      },
      {
        targets: ['student-course-grades'],
        title: 'Mis calificaciones',
        description: 'Aquí puedes consultar las notas registradas y ver cómo aportan al resultado de la materia.',
        side: 'top',
      },
      {
        targets: ['student-course-attendance'],
        title: 'Asistencia',
        description: 'Consulta aquí si hay sesiones disponibles y el estado de tu registro.',
        side: 'bottom',
      },
      {
        targets: ['student-course-navigation'],
        title: 'Secciones de la materia',
        description: 'Usa esta navegación para ir directamente a la información que quieres consultar.',
        side: 'bottom',
      },
      {
        title: 'Ya conoces tu materia',
        description: 'Si quieres repasar estas secciones, puedes iniciar la guía de nuevo desde Ayuda.',
      },
    ],
  },
  'assistant-course': {
    version: 1,
    route: enrollmentOverview,
    requiredTarget: 'assistant-course-heading',
    steps: [
      {
        targets: ['assistant-course-heading'],
        title: 'Tu materia',
        description: 'Desde esta pantalla puedes consultar tu materia y acceder a sus herramientas de gestión.',
        side: 'bottom',
      },
      {
        targets: ['assistant-course-information'],
        title: 'Información general',
        description: 'Consulta aquí el semestre y el grupo de la materia.',
        side: 'bottom',
      },
      {
        targets: ['assistant-course-students'],
        title: 'Estudiantes asignados',
        description: 'En Estudiantes puedes buscar a las personas matriculadas y consultar su información.',
        side: 'top',
      },
      {
        targets: ['assistant-course-grades'],
        title: 'Gestión de calificaciones',
        description: 'Gestionar calificaciones abre la planilla de notas disponible para esta materia.',
        side: 'top',
      },
      {
        targets: ['assistant-course-attendance'],
        title: 'Control de asistencia',
        description: 'Tomar asistencia abre la pantalla donde puedes consultar las sesiones de la materia.',
        side: 'top',
      },
      {
        targets: ['assistant-course-configure'],
        title: 'Configurar la materia',
        description: 'Abre la configuración para revisar los criterios y porcentajes de tu evaluación.',
        side: 'bottom',
      },
      {
        title: 'Ya conoces tu materia',
        description: 'Puedes volver a revisar las herramientas disponibles desde Ayuda.',
      },
    ],
  },
  'assistant-course-configuration': {
    version: 4,
    route: enrollmentOverview,
    requiredTarget: 'assistant-configuration-heading',
    steps: [
      {
        targets: ['assistant-configuration-heading'],
        title: 'Configuración de la materia',
        description: 'En este formulario puedes definir cómo se organiza la evaluación del auxiliar.',
        side: 'bottom',
      },
      {
        targets: ['assistant-configuration-scheme'],
        title: 'Esquema de calificaciones',
        description: 'Usa Nombre y Descripción para identificar el esquema de evaluación.',
        side: 'bottom',
      },
      {
        targets: ['assistant-course-academic-tools'],
        title: 'Herramientas de la materia',
        description:
          'Habilita el registro de asistencia y prácticas según la materia. Estas opciones son independientes de la ponderación y los informes.',
        side: 'bottom',
      },
      {
        targets: ['assistant-configuration-criteria'],
        title: 'Criterios de evaluación',
        description:
          'Busca y selecciona un tipo del catálogo. Los tipos seleccionados aparecen debajo con su ponderación.',
        side: 'top',
      },
      {
        targets: ['assistant-configuration-weights'],
        title: 'Porcentajes y ponderaciones',
        description:
          'Porcentaje del auxiliar indica su aporte a la nota final. Asigna 0% a los criterios con solo actividades informativas.',
        side: 'bottom',
      },
      {
        targets: ['assistant-configuration-save'],
        title: 'Guardar configuración',
        description:
          'Tras revisar los cambios, usa este botón para guardar. Se habilita cuando la configuración es válida.',
        side: 'top',
      },
      {
        title: 'Guía de configuración completada',
        description: 'Puedes repetir esta guía desde Ayuda cuando vuelvas a abrir la configuración.',
      },
    ],
  },
  'assistant-grades': {
    version: 3,
    route: /^\/dashboard\/enrollments\/\d+\/grades\/?$/,
    requiredTarget: 'assistant-grades-heading',
    steps: [
      {
        targets: ['assistant-grades-heading'],
        title: 'Registro de calificaciones',
        description: 'Consulta las notas de las actividades de esta materia.',
        side: 'bottom',
      },
      {
        targets: ['assistant-grades-activity', 'assistant-grades-criteria'],
        title: 'Seleccionar criterio o actividad',
        description:
          'Elige un criterio. Si el registro de prácticas está deshabilitado, puedes consultar sus notas existentes.',
        side: 'bottom',
      },
      {
        targets: ['assistant-grades-table'],
        title: 'Lista de estudiantes',
        description: 'La planilla muestra los estudiantes del grupo. Puedes buscar por nombre, CI o RU.',
        side: 'top',
      },
      {
        targets: ['assistant-grades-input'],
        repeatedTarget: true,
        title: 'Registrar notas',
        description:
          'Registra una nota por estudiante y actividad. Las actividades informativas quedan fuera del promedio del criterio.',
        side: 'top',
      },
      {
        targets: ['assistant-grades-errors', 'assistant-grades-scale'],
        title: 'Validación de calificaciones',
        description: 'La planilla indica la escala de registro y avisa si un valor no se puede guardar.',
        side: 'bottom',
      },
      {
        targets: ['assistant-grades-save'],
        title: 'Guardar calificaciones',
        description: 'Usa Guardar cuando hayas revisado los cambios pendientes y corregido los valores inválidos.',
        side: 'top',
      },
      {
        title: 'Ya conoces la planilla',
        description: 'Puedes repasar estas opciones desde Ayuda.',
      },
    ],
  },
  'assistant-attendance': {
    version: 1,
    route: /^\/dashboard\/enrollments\/\d+\/attendance\/?$/,
    requiredTarget: 'assistant-attendance-heading',
    steps: [
      {
        targets: ['assistant-attendance-heading'],
        title: 'Control de asistencia',
        description: 'Consulta las sesiones y los registros de asistencia de esta materia.',
        side: 'bottom',
      },
      {
        targets: ['assistant-attendance-recent', 'assistant-attendance-navigation'],
        title: 'Sesiones de asistencia',
        description: 'Puedes consultar Historial rápido o buscar una clase en Historial de sesiones.',
        side: 'bottom',
      },
      {
        targets: ['assistant-attendance-create', 'assistant-attendance-history-create'],
        title: 'Nueva sesión',
        description: 'Desde Nueva sesión puedes preparar un registro para otra clase.',
        side: 'bottom',
      },
      {
        targets: ['assistant-attendance-manual'],
        repeatedTarget: true,
        title: 'Registro manual',
        description: 'Usa los controles habilitados en las filas para registrar o corregir la asistencia.',
        side: 'top',
      },
      {
        targets: ['assistant-attendance-qr'],
        title: 'Registro mediante QR',
        description: 'Mostrar QR presenta el código de la sesión abierta para que los estudiantes accedan al registro.',
        side: 'bottom',
      },
      {
        targets: ['assistant-attendance-geo'],
        title: 'Verificación de ubicación',
        description: 'Este acceso muestra la configuración de ubicación que usa la sesión para validar el registro.',
        side: 'bottom',
      },
      {
        targets: ['assistant-attendance-records', 'assistant-attendance-history'],
        title: 'Revisar asistencias',
        description: 'Consulta los registros de la sesión y el estado de los estudiantes en la planilla.',
        side: 'top',
      },
      {
        targets: ['assistant-attendance-save'],
        title: 'Guardar asistencia',
        description: 'Revisa las marcas pendientes antes de guardar los cambios de la planilla.',
        side: 'top',
      },
      {
        title: 'Ya conoces las opciones de asistencia',
        description: 'Puedes repasar estas opciones desde Ayuda.',
      },
    ],
  },
  'assistant-reports': {
    version: 2,
    route: /^\/dashboard\/enrollments\/\d+\/reports\/?$/,
    requiredTarget: 'assistant-reports-heading',
    steps: [
      {
        targets: ['assistant-reports-heading'],
        title: 'Generación de informes',
        description: 'Desde esta pantalla puedes preparar, revisar y descargar los documentos de tu auxiliatura.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-context'],
        title: 'Información de tu materia',
        description: 'Verifica la materia, el grupo y el semestre antes de completar tus documentos.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-sections'],
        title: 'Secciones del informe',
        description:
          'Revisa los datos, horarios, sesiones y documentos. El detalle de prácticas usa las actividades habilitadas para informes.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-fields'],
        title: 'Completar información',
        description:
          'Completa los datos de presentación, como el docente y la fecha de entrega. El borrador conserva tu avance.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-classes'],
        title: 'Clases y actividades',
        description:
          'En Sesiones registradas puedes consultar los temas y actividades de las clases y revisar cuáles cuentan para el informe.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-required', 'assistant-reports-document-status'],
        title: 'Información requerida',
        description:
          'Cada documento tiene sus propios requisitos. Revisa el estado y los datos pendientes junto a su botón de descarga.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-save'],
        title: 'Guardar tu avance',
        description:
          'Usa Guardar para confirmar los cambios del borrador y de las clases. El mensaje debajo indica su estado.',
        side: 'bottom',
      },
      {
        targets: ['assistant-reports-docx'],
        title: 'Descargar documentos',
        description:
          'Cada tarjeta permite descargar su archivo Word cuando está listo. Hay rotulado, carta, informe DSA e informe final.',
        side: 'top',
      },
      {
        targets: ['assistant-reports-zip'],
        title: 'Descarga conjunta',
        description:
          'Descargar todos los informes reúne los cuatro documentos en un ZIP cuando cumplen sus requisitos.',
        side: 'top',
      },
      {
        title: 'Ya conoces Generación de informes',
        description: 'Puedes repasar cómo preparar, guardar y descargar tus documentos desde Ayuda.',
      },
    ],
  },
  'admin-roles-permissions': {
    version: 1,
    route: /^\/dashboard\/super-admin\/(?:roles|permissions)\/?$/,
    requiredTarget: 'admin-roles-heading',
    steps: [
      {
        targets: ['admin-roles-heading'],
        title: 'Gestión de roles y permisos',
        description: 'Un rol reúne las autorizaciones que determinan qué puede hacer un usuario.',
      },
      {
        targets: ['admin-roles-table'],
        title: 'Roles del sistema',
        description: 'Consulta los roles, su estado y los permisos asociados.',
      },
      {
        targets: ['admin-permissions-catalog'],
        title: 'Catálogo de permisos',
        description: 'Consulta las claves, su grupo y estado. La asignación de accesos se revisa desde Roles.',
      },
      {
        targets: ['admin-permissions-filter'],
        title: 'Filtrar permisos',
        description: 'Puedes buscar por clave o descripción y filtrar por estado o grupo.',
      },
      {
        targets: ['admin-roles-search'],
        title: 'Buscar roles',
        description: 'Usa Buscar rol y el filtro Estado para localizar un registro.',
      },
      {
        targets: ['admin-roles-manage'],
        repeatedTarget: true,
        title: 'Configuración del rol',
        description:
          'Usa las acciones disponibles para abrir el formulario de un rol y consultar o editar su configuración.',
      },
      {
        targets: ['admin-roles-permissions'],
        title: 'Permisos disponibles',
        description: 'Revisa las autorizaciones. Cambiar una selección puede afectar a quienes tienen asignado el rol.',
      },
      {
        targets: ['admin-roles-save'],
        title: 'Aplicar cambios',
        description:
          'Revisa los permisos y usa Editar o Guardar cuando quieras aplicar los cambios de forma explícita.',
      },
      {
        title: 'Ya conoces Roles y permisos',
        description: 'Revisa el alcance de cada autorización antes de cambiarla. Puedes repetir la guía desde Ayuda.',
      },
    ],
  },
  'admin-bulk-import': {
    version: 1,
    route: /^\/dashboard\/(?:super-admin\/users|admin\/careers\/\d+\/students|enrollments\/\d+\/students)\/import\/?$/,
    requiredTarget: 'admin-import-heading',
    steps: [
      {
        targets: ['admin-import-heading'],
        title: 'Importaciones masivas',
        description:
          'Esta pantalla permite preparar, revisar y confirmar un archivo para registrar varios datos a la vez.',
      },
      {
        targets: ['admin-import-stages'],
        title: 'Etapas de la importación',
        description: 'El indicador muestra la preparación, la revisión y el resultado de la operación.',
      },
      {
        targets: ['admin-import-operation'],
        title: 'Tipo y destino',
        description: 'Comprueba el rol o el destino que aparece en esta pantalla antes de preparar el archivo.',
      },
      {
        targets: ['admin-import-template'],
        title: 'Plantilla de importación',
        description: 'La plantilla de esta operación incluye las columnas que requiere el archivo.',
      },
      {
        targets: ['admin-import-instructions'],
        title: 'Preparar los datos',
        description:
          'Revisa las instrucciones para saber qué datos son obligatorios y qué registros se pueden procesar.',
      },
      {
        targets: ['admin-import-file'],
        title: 'Seleccionar archivo',
        description: 'Selecciona el archivo Excel que quieras revisar. Elegirlo deja el archivo listo para validar.',
      },
      {
        targets: ['admin-import-review', 'admin-import-validate'],
        title: 'Revisar los datos',
        description: 'Revisar archivo valida las filas. Comprueba el resultado antes de confirmar.',
      },
      {
        targets: ['admin-import-issues'],
        title: 'Corregir observaciones',
        description: 'Corrige las filas con errores en el archivo y vuelve a revisarlo fuera de la guía.',
      },
      {
        targets: ['admin-import-confirm'],
        title: 'Confirmar importación',
        description: 'Cuando la revisión permita continuar, este botón abre la confirmación explícita.',
      },
      {
        targets: ['admin-import-result'],
        title: 'Resultado de la importación',
        description: 'Consulta el estado y los recuentos de la operación que ya ejecutaste.',
      },
      {
        title: 'De la revisión al resultado',
        description:
          'Tras revisar el archivo, confirma solo si los datos son correctos. El resultado aparecerá después de procesarlo.',
      },
    ],
  },
} satisfies Record<string, TourDefinition>;

export type TourId = keyof typeof tours;

export function visibleTarget(name: string, scrollableCell = false): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find((element) => {
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);

    return (
      rect.width > 0 &&
      rect.height > 0 &&
      (scrollableCell || (rect.right > 0 && rect.left < document.documentElement.clientWidth)) &&
      style.visibility === 'visible' &&
      !element.closest('[inert], [aria-hidden="true"]')
    );
  });
}

export function getTourSteps(id: TourId, findTarget = visibleTarget): DriveStep[] {
  const tour: TourDefinition = tours[id];

  if (!findTarget(tour.requiredTarget)) return [];

  return tour.steps.flatMap(({ targets, title, description, side, repeatedTarget }) => {
    const target = targets?.find((name) => findTarget(name, repeatedTarget));

    if (targets && !target) return [];

    return [
      {
        element: target && repeatedTarget ? findTarget(target, true) : target ? `[data-tour="${target}"]` : undefined,
        popover: { title, description, side },
        skipMissingElement: true,
      },
    ];
  });
}

export function isTourReady(id: TourId, screen: ParentNode, findTarget = visibleTarget) {
  return !screen.querySelector('[data-tour-pending]') && Boolean(findTarget(tours[id].requiredTarget));
}
