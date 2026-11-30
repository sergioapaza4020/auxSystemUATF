import type * as React from 'react';

import { describe, expect, it, vi } from 'vitest';
import { Button, TextField } from '@mui/material';

import { elements } from '@/test-utils/hook-harness';
import { ReportSessionMetadataEditor } from './ReportSessionMetadataEditor';

describe('ReportSessionMetadataEditor', () => {
  it('keeps topic and activity locally controlled and has no per-session save button', () => {
    const onChange = vi.fn();

    const tree = ReportSessionMetadataEditor({
      topic: 'Controlador de versiones',
      activity: 'Introducción a Git',
      disabled: false,
      onChange,
    });

    const fields = elements<React.ComponentProps<typeof TextField>>(tree, TextField);

    expect(fields.map(({ props }) => [props.label, props.value])).toEqual([
      ['Tema de la clase', 'Controlador de versiones'],
      ['Actividad desarrollada', 'Introducción a Git'],
    ]);
    fields[1].props.onChange?.({ target: { value: '  Práctica de Git  ' } } as React.ChangeEvent<HTMLInputElement>);
    expect(onChange).toHaveBeenCalledWith('activity', '  Práctica de Git  ');
    expect(elements(tree, Button)).toHaveLength(0);
  });
});
