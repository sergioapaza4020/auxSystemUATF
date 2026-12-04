'use client';

import { useEffect, useState } from 'react';

import { Autocomplete, TextField } from '@mui/material';

import { getAuditOptions } from '@/api/audit-log.service';
import type { AuditLookupKind, AuditOption } from '@/interfaces/audit-log.interface';

export function AuditLookup({
  kind,
  label,
  value,
  onChange,
}: {
  kind: AuditLookupKind;
  label: string;
  value: AuditOption | null;
  onChange: (item: AuditOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [options, setOptions] = useState<AuditOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();

    setLoading(true);
    setFailed(false);
    setOptions([]);

    const timer = window.setTimeout(() => {
      void getAuditOptions(kind, term, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setOptions(items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, open, term]);

  return (
    <Autocomplete
      size='small'
      open={open}
      onOpen={() => setOpen(true)}
      onClose={() => {
        setOpen(false);
        setTerm('');
      }}
      value={value}
      options={value && !options.some((item) => item.id === value.id) ? [value, ...options] : options}
      filterSelectedOptions
      filterOptions={(items) => items}
      onChange={(_, selected) => onChange(selected)}
      onInputChange={(_, text, reason) => {
        if (reason === 'input' || reason === 'clear') setTerm(text);
      }}
      getOptionLabel={(item) => (item.hint ? `${item.label} — ${item.hint}` : item.label)}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      loading={loading}
      loadingText='Buscando…'
      noOptionsText={failed ? 'No se pudo buscar. Vuelve a abrir el selector.' : 'Sin resultados'}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          error={failed && open}
          inputProps={{ ...params.inputProps, maxLength: 80 }}
        />
      )}
    />
  );
}
