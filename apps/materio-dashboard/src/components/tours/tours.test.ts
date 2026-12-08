import { afterEach, describe, expect, it, vi } from 'vitest';

import { getTourSteps, isTourReady, tours } from './tour-registry';
import { preferenceKey, readPreference, recordPreference } from './tour-storage';

const element = {} as HTMLElement;

afterEach(() => vi.unstubAllGlobals());

describe('registro de guías', () => {
  it('solo habilita las rutas de ambas pantallas', () => {
    expect(tours.home.route.test('/dashboard')).toBe(true);
    expect(tours.home.route.test('/dashboard/admin')).toBe(false);
    expect(tours['student-course'].route.test('/dashboard/enrollments/12')).toBe(true);
    expect(tours['student-course'].route.test('/dashboard/enrollments/12/attendance')).toBe(false);
  });

  it('espera la salida del skeleton y la presencia del encabezado', () => {
    const screen = { querySelector: vi.fn().mockReturnValueOnce(element).mockReturnValue(null) };
    const findTarget = vi.fn().mockReturnValueOnce(undefined).mockReturnValue(element);
    const root = screen as unknown as ParentNode;

    expect(isTourReady('student-course', root, findTarget)).toBe(false);
    expect(findTarget).not.toHaveBeenCalled();
    expect(isTourReady('student-course', root, findTarget)).toBe(false);
    expect(isTourReady('student-course', root, findTarget)).toBe(true);
  });

  it('omite objetivos opcionales y usa el control del menú cuando el sidebar está oculto', () => {
    const mobile = new Set(['home-heading', 'home-menu-toggle', 'home-my-subjects', 'screen-help']);
    const steps = getTourSteps('home', (name) => (mobile.has(name) ? element : undefined));

    expect(steps.map(({ popover }) => popover?.title)).toEqual([
      'Bienvenido a SIGAD UATF',
      'Tu pantalla principal',
      'Menú de navegación',
      'Mis materias',
      'Ayuda de esta pantalla',
    ]);
    expect(steps[0].element).toBeUndefined();
    expect(steps[2].element).toBe('[data-tour="home-menu-toggle"]');
    expect(getTourSteps('student-course', () => undefined)).toEqual([]);
  });
});

describe('assistant tours', () => {
  it('requires a different rendered context for each versioned guide on the same route', () => {
    const ids = ['assistant-course', 'assistant-course-configuration'] as const;
    const name = tours['assistant-course'].requiredTarget;
    const target = (key: string) => (name === key ? element : undefined);

    for (const id of ids) {
      expect(tours[id].version).toBe(id === 'assistant-course-configuration' ? 4 : 1);
      expect(tours[id].route.test('/dashboard/enrollments/17')).toBe(true);
      expect(tours[id].route.test('/dashboard/enrollments/17/grades')).toBe(false);
    }

    expect(getTourSteps(ids[0], target)).toHaveLength(2);
    expect(getTourSteps(ids[1], target)).toEqual([]);
  });

  it('walks the real form controls in order and keeps only available overview steps', () => {
    const optional = new Set(['assistant-course-heading', 'assistant-course-information', 'assistant-course-students']);
    const overview = getTourSteps('assistant-course', (name) => (optional.has(name) ? element : undefined));
    const form = getTourSteps('assistant-course-configuration', () => element);

    expect(overview.map(({ element }) => element)).toEqual([
      '[data-tour="assistant-course-heading"]',
      '[data-tour="assistant-course-information"]',
      '[data-tour="assistant-course-students"]',
      undefined,
    ]);
    expect(form.map(({ element }) => element)).toEqual([
      '[data-tour="assistant-configuration-heading"]',
      '[data-tour="assistant-configuration-scheme"]',
      '[data-tour="assistant-course-academic-tools"]',
      '[data-tour="assistant-configuration-criteria"]',
      '[data-tour="assistant-configuration-weights"]',
      '[data-tour="assistant-configuration-save"]',
      undefined,
    ]);
  });

  it('records completion independently from TOUR-1 and the other assistant guide', () => {
    const storage = new Map<string, string>();

    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => storage.get(key), setItem: storage.set.bind(storage) },
    });
    recordPreference(preferenceKey(3, 'home'), true);
    recordPreference(preferenceKey(3, 'assistant-course-configuration'), true);

    expect(readPreference(preferenceKey(3, 'home'))?.completed).toBe(true);
    expect(readPreference(preferenceKey(3, 'student-course'))).toBeUndefined();
    expect(readPreference(preferenceKey(3, 'assistant-course'))).toBeUndefined();
    expect(readPreference(preferenceKey(3, 'assistant-course-configuration'))?.completed).toBe(true);
  });
});

describe('preferencias', () => {
  it('conserva la finalización y separa por usuario, guía y versión', () => {
    const storage = new Map<string, string>();

    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => storage.get(key), setItem: storage.set.bind(storage) },
    });
    const key = preferenceKey(5, 'home');

    recordPreference(key);
    expect(readPreference(key)).toEqual({ invited: true, completed: false });
    recordPreference(key, true);
    recordPreference(key);
    expect(readPreference(key)).toEqual({ invited: true, completed: true });
    expect(readPreference(preferenceKey(6, 'home'))).toBeUndefined();
    expect(readPreference(preferenceKey(5, 'student-course'))).toBeUndefined();
    expect(readPreference(preferenceKey(5, 'home', 2))).toBeUndefined();
  });

  it('tolera almacenamiento bloqueado y recuerda la invitación en memoria', () => {
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('Storage unavailable');
      },
    });
    const key = preferenceKey(7, 'student-course');

    expect(readPreference(key)).toBeUndefined();
    recordPreference(key);
    expect(readPreference(key)).toEqual({ invited: true, completed: false });
    recordPreference(key, true);
    expect(readPreference(key)?.completed).toBe(true);
  });
});
