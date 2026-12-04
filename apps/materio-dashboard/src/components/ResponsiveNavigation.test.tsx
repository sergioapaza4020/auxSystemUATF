import * as React from 'react';

import { Button, Menu, MenuItem } from '@mui/material';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { elements, hookHarness } from '@/test-utils/hook-harness';

import ResponsiveNavigation from './ResponsiveNavigation';

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useEffect: vi.fn(),
  useMemo: vi.fn(),
  useCallback: vi.fn(),
  useId: () => 'section-choice',
  useRef: vi.fn(),
  useState: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

describe('ResponsiveNavigation', () => {
  it.each([false, true])('switches to a controlled menu (section focus: %s)', (scrollsToSection) => {
    let measure: ResizeObserverCallback = () => undefined;
    let width = 700;

    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          measure = callback;
        }

        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('document', { activeElement: null });

    const onSelect = vi.fn();
    const focusSection = vi.fn();

    const items = [
      { id: 'a', label: 'General', controls: 'panel-a' },
      { id: 'b', label: 'Historial', controls: 'panel-b' },
      { id: 'c', label: 'Revisión', disabled: true },
    ];

    const menuButton = (tree: React.ReactNode) => elements<React.ComponentProps<typeof Button>>(tree, Button)[0];
    const bounds = (size: () => number) => ({ getBoundingClientRect: () => ({ width: size() }) });

    let value = 'a';

    const h = hookHarness(() => {
      const tree = ResponsiveNavigation({
        label: 'Secciones',
        items,
        value,
        onSelect: (id) => {
          value = id;
          onSelect(id);
        },
        focusSection: scrollsToSection ? focusSection : undefined,
        children: <a href='#a'>General</a>,
      });

      const outer = tree as React.ReactElement<{ children: React.ReactNode }> & {
        ref: React.MutableRefObject<unknown>;
      };

      const inner = React.Children.toArray(outer.props.children)[0] as React.ReactElement & {
        ref: React.MutableRefObject<unknown>;
      };

      outer.ref.current = bounds(() => width);
      inner.ref.current = { ...bounds(() => 550), contains: () => false };

      return tree;
    });

    expect(menuButton(h.render())).toBeUndefined();
    width = 360;
    const resize = () => Reflect.apply(measure, undefined, [[], {}]);

    resize();
    const button = menuButton(h.render());

    expect(button.props['aria-label']).toBe('Secciones: General');
    expect(button.props['aria-expanded']).toBe(false);
    Reflect.apply(button.props.onClick!, undefined, []);

    const tree = h.render();
    const menu = elements<React.ComponentProps<typeof Menu>>(tree, Menu)[0];
    const options = elements<React.ComponentProps<typeof MenuItem>>(tree, MenuItem);

    expect(menu.props.open).toBe(true);
    expect(options[0].props).toMatchObject({ role: 'menuitemradio', 'aria-checked': true });
    expect(options[1].props).toMatchObject({ 'aria-controls': 'panel-b', 'aria-checked': false });
    expect(options[2].props.disabled).toBe(true);
    Reflect.apply(options[1].props.onClick!, undefined, []);

    if (scrollsToSection) {
      expect(onSelect).not.toHaveBeenCalled();
      const closingMenu = elements<React.ComponentProps<typeof Menu>>(h.render(), Menu)[0];

      expect(closingMenu.props.open).toBe(false);
      closingMenu.props.onTransitionExited?.();
      expect(focusSection).toHaveBeenCalledExactlyOnceWith('b');
    }

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('b');
    expect(menuButton(h.render()).props['aria-label']).toBe('Secciones: Historial');

    width = 700;
    resize();
    expect(menuButton(h.render())).toBeUndefined();
    h.unmount();
  });
});
