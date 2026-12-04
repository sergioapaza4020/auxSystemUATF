import type * as React from 'react';

import { Box, Button, TextField } from '@mui/material';
import { beforeEach, expect, it, vi } from 'vitest';

import { getAuditPage } from '@/api/audit-log.service';
import { useAuth } from '@/hooks/useAuth';
import { elements, hookHarness } from '@/test-utils/hook-harness';
import { AuditLookup } from './AuditLookup';
import { DateField } from '@/components/DateField';
import { AuditConsole, AuditView, auditDateRange, auditResponsible } from './AuditConsole';

vi.mock('react', async () => ({
  ...(await vi.importActual<typeof React>('react')),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useMemo: vi.fn(),
  useRef: vi.fn(),
  useCallback: vi.fn(),
}));
vi.mock('@/api/audit-log.service', () => ({ getAuditPage: vi.fn(), getAuditDetail: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

it('keeps page access disabled for an ADMIN with the read permission', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: {
      idUser: 2,
      idSession: 1,
      username: 'fixture',
      email: 'fixture@example.test',
      name: 'Fixture',
      roles: ['ADMIN'],
      permissions: ['audit-log.read'],
    },
    loading: false,
    refreshUser: vi.fn(),
    logout: vi.fn(),
  });
  expect(AuditConsole().props.children).toContain('No tienes permiso');
  expect(getAuditPage).not.toHaveBeenCalled();
});

it('applies submitted filters, preserves the next cursor and clears the query', async () => {
  vi.mocked(getAuditPage).mockResolvedValue({ data: [], meta: { hasNextPage: true, nextCursor: 'next' } });
  const view = hookHarness(AuditView);

  const input = () =>
    elements<{ kind: string; onChange: (item: { id: number; label: string; hint: string | null }) => void }>(
      view.render(),
      AuditLookup,
    ).find((field) => field.props.kind === 'users');

  const choose = (label: string) =>
    elements<{ children?: string; onClick: () => void }>(view.render(), Button).find(
      (button) => button.props.children === label,
    );

  view.render();
  await Promise.resolve();
  input()?.props.onChange({ id: 17, label: 'Usuario de prueba', hint: null });
  expect(getAuditPage).toHaveBeenCalledTimes(1);

  const form = elements<{ component?: string; onSubmit: (event: { preventDefault: () => void }) => void }>(
    view.render(),
    Box,
  ).find((element) => element.props.component === 'form');

  form?.props.onSubmit({ preventDefault: vi.fn() });
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ actorId: '17' }, undefined, expect.any(AbortSignal));
  await Promise.resolve();
  await Promise.resolve();
  choose('Siguiente')?.props.onClick();
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ actorId: '17' }, 'next', expect.any(AbortSignal));
  choose('Anterior')?.props.onClick();
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ actorId: '17' }, undefined, expect.any(AbortSignal));

  const size = () =>
    elements<{ label?: string; onChange: (event: { target: { value: string } }) => void }>(
      view.render(),
      TextField,
    ).find((field) => field.props.label === 'Filas por página');

  size()?.props.onChange({ target: { value: '10' } });
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ actorId: '17', limit: '10' }, undefined, expect.any(AbortSignal));
  size()?.props.onChange({ target: { value: '25' } });
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ actorId: '17', limit: '25' }, undefined, expect.any(AbortSignal));
  choose('Limpiar filtros')?.props.onClick();
  view.render();
  expect(getAuditPage).toHaveBeenLastCalledWith({ limit: '25' }, undefined, expect.any(AbortSignal));
  view.unmount();
});

it('reuses both modern date fields and preserves the complete final local day', () => {
  vi.mocked(getAuditPage).mockResolvedValue({ data: [], meta: { hasNextPage: false, nextCursor: null } });
  const view = hookHarness(AuditView);

  expect(elements<{ label: string }>(view.render(), DateField).map((element) => element.props.label)).toEqual([
    'Desde',
    'Hasta',
  ]);
  expect(auditDateRange('2026-12-01', '2026-12-01')).toEqual({
    from: new Date(2026, 11, 1).toISOString(),
    to: new Date(2026, 11, 2).toISOString(),
  });
  expect(() => auditDateRange('2026-12-02', '2026-12-01')).toThrow('Desde');
  view.unmount();
});

it('displays a human initiator for worker events and readable labels for unavailable or technical actors', () => {
  const actor = {
    actorType: 'USER',
    actorId: 18,
    executorId: 'USER_IMPORT_WORKER',
    responsibleUser: { id: 18, name: 'María López' },
  };

  expect(auditResponsible(actor)).toBe('María López');
  expect(auditResponsible({ ...actor, responsibleUser: null })).toBe('Usuario no disponible');
  expect(auditResponsible({ ...actor, actorType: 'SERVICE', actorId: null, responsibleUser: null })).toBe(
    'Servicio de importación de usuarios',
  );
});
