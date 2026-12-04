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
