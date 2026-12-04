import type { DriveStep } from 'driver.js';

type TourStep = {
  targets?: readonly string[];
  title: string;
  description: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
};

type TourDefinition = {
  version: number;
  route: RegExp;
  requiredTarget: string;
  steps: readonly TourStep[];
};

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
    route: /^\/dashboard\/enrollments\/\d+\/?$/,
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
} satisfies Record<string, TourDefinition>;

export type TourId = keyof typeof tours;

export function visibleTarget(name: string): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find((element) => {
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);

    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.left < document.documentElement.clientWidth &&
      style.visibility === 'visible' &&
      !element.closest('[inert], [aria-hidden="true"]')
    );
  });
}

export function getTourSteps(id: TourId, findTarget = visibleTarget): DriveStep[] {
  const tour: TourDefinition = tours[id];

  if (!findTarget(tour.requiredTarget)) return [];

  return tour.steps.flatMap(({ targets, title, description, side }) => {
    const target = targets?.find((name) => findTarget(name));

    if (targets && !target) return [];

    return [
      {
        element: target ? `[data-tour="${target}"]` : undefined,
        popover: { title, description, side },
        skipMissingElement: true,
      },
    ];
  });
}

export function isTourReady(id: TourId, screen: ParentNode, findTarget = visibleTarget) {
  return !screen.querySelector('[data-tour-pending]') && Boolean(findTarget(tours[id].requiredTarget));
}
