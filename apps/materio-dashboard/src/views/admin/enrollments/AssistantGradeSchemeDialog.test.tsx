import type * as React from 'react';

import { Alert, Autocomplete, Button, Dialog, DialogTitle, TextField } from '@mui/material';
import type { AutocompleteProps } from '@mui/material';

import { describe, expect, it, vi } from 'vitest';

import type { IGradeItem } from '@/interfaces/grade-items/grade-item.interface';

import { TourLauncher } from '@/components/tours/TourLauncher';
import { elements, hookHarness } from '@/test-utils/hook-harness';
import { GradeSchemeItemsEditor } from '../grade-schemes/components/GradeSchemeItemsEditor';
import { AssistantGradeSchemeDialog } from './AssistantGradeSchemeDialog';

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  useMemo: vi.fn(),
  useCallback: vi.fn(),
}));

type Props = Parameters<typeof AssistantGradeSchemeDialog>[0];
type EditorProps = Parameters<typeof GradeSchemeItemsEditor>[0];
type ButtonProps = { children?: React.ReactNode; onClick?: () => void; disabled?: boolean; type?: string };

function setup(hasAcademicData: boolean) {
  const laboratory = { idGradeItem: 3, name: 'Laboratorio', isActive: true };
  const practices = { idGradeItem: 2, name: 'Prácticas', isActive: true };

  const props: Props = {
    open: true,
    loading: false,
    loadingGradeItems: false,
    gradeItems: [practices, laboratory],
    onClose: vi.fn(),
    onSubmit: vi.fn().mockResolvedValue(undefined),
    initialValue: {
      assistantPercentage: 20,
      details: [
        { idGradeSchemeDetail: 20, percentage: 70, order: 1, gradeItem: { idGradeItem: 2 } },
        { idGradeSchemeDetail: 30, percentage: 30, order: 2, gradeItem: { idGradeItem: 3 }, hasAcademicData },
      ],
    },
  };

  const harness = hookHarness(() => AssistantGradeSchemeDialog(props));

  harness.render();

  return { harness, props, laboratory, practices };
}

describe('Configuration tour in the existing editor', () => {
  it('waits for the open, authorized editor and suspends only its focus trap during the guide', () => {
    const f = setup(false);
    const launchers = () => elements<React.ComponentProps<typeof TourLauncher>>(f.harness.render(), TourLauncher);

    expect(launchers()).toHaveLength(0);
    f.props.guideConfiguration = true;
    f.props.loadingGradeItems = true;
    expect(launchers()).toHaveLength(0);
    f.props.loadingGradeItems = false;
    f.props.gradeItemsError = 'Catalog unavailable';
    expect(launchers()).toHaveLength(0);
    f.props.gradeItemsError = undefined;

    const launcher = launchers()[0].props;

    expect(launcher.id).toBe('assistant-course-configuration');
    launcher.onRunningChange?.(true);

    const active = f.harness.render();

    expect(active.type).toBe(Dialog);
    expect(active.props).toMatchObject({ disableEnforceFocus: true, disableEscapeKeyDown: true, onClose: undefined });
    launcher.onRunningChange?.(false);
    expect(f.harness.render().props).toMatchObject({ disableEnforceFocus: false, disableEscapeKeyDown: false });
    expect(f.props.onSubmit).not.toHaveBeenCalled();

    f.props.open = false;
    expect(launchers()).toHaveLength(0);
    f.harness.unmount();
  });
});

it('validates duplicates and selects the new contextual type after creation', async () => {
  const f = setup(false);
  const custom = { idGradeItem: 50, name: 'Defensa oral', scopeCourseId: 1, isActive: true };

  f.props.onCreateType = vi.fn().mockResolvedValue(custom);
  f.props.gradeItems.push(custom);

  const field = () =>
    elements<React.ComponentProps<typeof TextField>>(f.harness.render(), TextField).find(
      ({ props }) => props.label === 'Nuevo tipo de evaluación',
    )!;

  const create = () =>
    elements<ButtonProps>(f.harness.render(), Button).find(({ props }) => props.children === 'Crear tipo')!;

  field().props.onChange!({ target: { value: '  LABORATORIO ' } } as React.ChangeEvent<HTMLInputElement>);
  expect(field().props.error).toBe(true);
  expect(create().props.disabled).toBe(true);
  field().props.onChange!({ target: { value: 'Proyecto' } } as React.ChangeEvent<HTMLInputElement>);
  await create().props.onClick!();
  expect(f.props.onCreateType).toHaveBeenCalledWith('Proyecto');
  const editor = elements<EditorProps>(f.harness.render(), GradeSchemeItemsEditor)[0].props;

  expect(editor.gradeItems).toContain(custom);
  expect(editor.details).toContainEqual(expect.objectContaining({ gradeItem: { idGradeItem: 50 }, percentage: 0 }));
});

it('searches beyond 20 options and reuses a global or contextual ID', () => {
  const f = setup(false);

  const many = Array.from({ length: 24 }, (_, index) => ({
    idGradeItem: 100 + index,
    name: `Proyecto ${index}`,
    isActive: true,
    scopeCourseId: 1,
  }));

  const selector = () =>
    elements<AutocompleteProps<IGradeItem, false, false, false>>(f.harness.render(), Autocomplete)[0].props;

  const base = f.props.gradeItems;

  f.props.gradeItems = [];
  expect(selector()).toMatchObject({ options: [], noOptionsText: 'No hay tipos disponibles para esta búsqueda' });
  f.props.gradeItems = [...base, ...many.slice(0, 18)];
  expect(selector().options).toHaveLength(20);
  f.props.gradeItems = base;

  f.props.gradeItems = [...f.props.gradeItems, ...many, { idGradeItem: 900, name: 'Examen final', isActive: true }];

  const props = elements<AutocompleteProps<IGradeItem, false, false, false>>(f.harness.render(), Autocomplete)[0].props;

  const matches = props.filterOptions!(props.options.slice(), {
    inputValue: '  PROYECTO    23 ',
    getOptionLabel: props.getOptionLabel!,
  });

  expect(props.options).toHaveLength(26);
  expect(matches).toEqual([many[23]]);
  props.onChange!({} as React.SyntheticEvent, many[23], 'selectOption');
  expect(elements<EditorProps>(f.harness.render(), GradeSchemeItemsEditor)[0].props.details).toContainEqual(
    expect.objectContaining({ gradeItem: { idGradeItem: many[23].idGradeItem } }),
  );
});

describe('Assistant criterion removal and redistribution', () => {
  it.each([true, false])('requires explicit confirmation before removing a criterion (data=%s)', (hasData) => {
    const f = setup(hasData);
    let tree = f.harness.render();

    elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.onGradeItemChange(f.laboratory, false);
    tree = f.harness.render();
    expect(
      elements<{ children: string }>(tree, DialogTitle).some(
        (title) => title.props.children === (hasData ? 'Desactivar y redistribuir' : 'Eliminar criterio'),
      ),
    ).toBe(true);
    expect(elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.details).toHaveLength(2);
    elements<ButtonProps>(tree, Button).find(
      (button) => button.props.children === (hasData ? 'Desactivar y redistribuir' : 'Eliminar y redistribuir'),
    )!.props.onClick!();
    tree = f.harness.render();
    expect(elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.totalPercentage).toBe(70);
    expect(elements<ButtonProps>(tree, Button).find((button) => button.props.type === 'submit')!.props.disabled).toBe(
      true,
    );
    elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.onPercentageChange(2, 100);
    tree = f.harness.render();
    expect(elements<ButtonProps>(tree, Button).find((button) => button.props.type === 'submit')!.props.disabled).toBe(
      false,
    );
    if (hasData) expect(elements(tree, Alert)).toHaveLength(1);
  });

  it('submits deactivation and new percentages together and displays specific backend errors', async () => {
    const f = setup(true);
    let tree = f.harness.render();

    elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.onGradeItemChange(f.laboratory, false);
    tree = f.harness.render();
    elements<ButtonProps>(tree, Button).find((button) => button.props.children === 'Desactivar y redistribuir')!.props
      .onClick!();
    tree = f.harness.render();
    elements<EditorProps>(tree, GradeSchemeItemsEditor)[0].props.onPercentageChange(2, 100);
    tree = f.harness.render();
    const { default: Form } = await import('@components/Form');

    const submit = elements<{ onSubmit: (event: { preventDefault: () => void }) => Promise<void> }>(tree, Form)[0].props
      .onSubmit;

    await submit({ preventDefault: vi.fn() });
    expect(f.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        deactivateDetailIds: [30],
        details: [expect.objectContaining({ percentage: 100 })],
      }),
    );
    vi.mocked(f.props.onSubmit).mockRejectedValueOnce(new Error('El criterio tiene actividades registradas.'));
    await submit({ preventDefault: vi.fn() });
    tree = f.harness.render();
    expect(
      elements<{ children: string }>(tree, Alert).some(
        (alert) => alert.props.children === 'El criterio tiene actividades registradas.',
      ),
    ).toBe(true);
  });
});
