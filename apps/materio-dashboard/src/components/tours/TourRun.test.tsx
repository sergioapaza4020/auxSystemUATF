import type * as React from 'react';
import { useEffect } from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config, DestroyReason, Driver } from 'driver.js';

import { TourRun } from './TourRun';

const mocks = vi.hoisted(() => ({
  driver: vi.fn<(config: Config) => Driver>(),
  getTourSteps: vi.fn(),
}));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  useEffect: vi.fn(),
}));
vi.mock('driver.js', () => ({ driver: mocks.driver }));
vi.mock('./tour-registry', () => ({ getTourSteps: mocks.getTourSteps }));

describe('ejecución de una guía', () => {
  const drive = vi.fn();
  const destroy = vi.fn();
  let cleanup: void | (() => void);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    vi.mocked(useEffect).mockImplementation((effect) => {
      cleanup = effect();
    });
    mocks.getTourSteps.mockReturnValue([{ popover: { title: 'Bienvenida' } }]);
    mocks.driver.mockReturnValue({ drive, destroy } as unknown as Driver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function emitDestroy(reason: DestroyReason) {
    const config = mocks.driver.mock.calls[0][0];

    config.onDestroyed?.(
      undefined,
      {},
      { config, driver: mocks.driver.mock.results[0].value, index: 0, state: {}, reason },
    );
  }

  it.each([
    ['done', true],
    ['close', false],
    ['escape', false],
  ] as const)('informa el resultado al cerrar con %s', (reason, completed) => {
    const onFinish = vi.fn();

    TourRun({ id: 'home', onFinish });
    expect(drive).toHaveBeenCalledOnce();
    expect(mocks.driver.mock.calls[0][0]).toMatchObject({ disableActiveInteraction: true, animate: false });
    emitDestroy(reason);
    expect(onFinish).toHaveBeenCalledExactlyOnceWith(completed);
  });

  it('destruye la instancia al desmontar sin registrar la interrupción como finalización', () => {
    const onFinish = vi.fn();

    destroy.mockImplementation(() => emitDestroy('api'));
    TourRun({ id: 'student-course', onFinish });
    cleanup?.();
    expect(destroy).toHaveBeenCalledOnce();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('no monta la instancia si desaparecen los objetivos antes de iniciar', () => {
    const onFinish = vi.fn();

    mocks.getTourSteps.mockReturnValue([]);
    TourRun({ id: 'student-course', onFinish });
    expect(mocks.driver).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledExactlyOnceWith(false);
  });
});
