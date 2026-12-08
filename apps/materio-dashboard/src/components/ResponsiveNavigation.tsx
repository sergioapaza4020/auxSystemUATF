'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Box, Button, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';

export type NavigationItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  controls?: string;
};

const useMeasureEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export default function ResponsiveNavigation({
  label,
  items,
  value,
  onSelect,
  focusSection,
  tourTarget,
  children,
}: {
  label: string;
  items: readonly NavigationItem[];
  value: string | undefined;
  onSelect: (id: string) => void;
  focusSection?: (id: string) => void;
  tourTarget?: string;
  children: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const inline = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const transferFocus = useRef<'compact' | 'inline'>();
  const pendingSection = useRef<string>();
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const id = useId();
  const selected = items.find((item) => item.id === value);

  useMeasureEffect(() => {
    const available = container.current;
    const required = inline.current;

    if (!available || !required) return;

    function measure() {
      if (!available || !required) return;
      const next = required.getBoundingClientRect().width > available.getBoundingClientRect().width;

      if (next && required.contains(document.activeElement)) transferFocus.current = 'compact';
      if (!next && trigger.current && trigger.current === document.activeElement) transferFocus.current = 'inline';
      setCompact(next);
      if (!next) setMenuOpen(false);
    }

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);

      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);

    observer.observe(available);
    observer.observe(required);

    return () => observer.disconnect();
  }, []);

  useMeasureEffect(() => {
    if (compact && transferFocus.current === 'compact') {
      trigger.current?.focus();
    } else if (!compact && transferFocus.current === 'inline') {
      inline.current?.querySelector<HTMLElement>('[aria-selected="true"], [aria-current]')?.focus();
    }

    transferFocus.current = undefined;
  }, [compact]);

  return (
    <Box ref={container} data-tour={tourTarget} sx={{ position: 'relative', minWidth: 0, overflow: 'clip' }}>
      {/* Keep measuring the inline links while only the compact control is available. */}
      <Box
        ref={inline}
        aria-hidden={compact || undefined}
        sx={{ width: 'max-content', ...(compact && { position: 'absolute', visibility: 'hidden' }) }}
      >
        {children}
      </Box>
      {compact && (
        <Button
          ref={trigger}
          id={`${id}-button`}
          fullWidth
          aria-label={selected ? `${label}: ${selected.label}` : label}
          aria-haspopup='menu'
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? `${id}-menu` : undefined}
          endIcon={<ExpandMoreIcon />}
          onClick={() => {
            trigger.current?.focus({ preventScroll: true });
            pendingSection.current = undefined;
            setMenuOpen(true);
          }}
          sx={{
            justifyContent: 'space-between',
            textAlign: 'start',
            minHeight: 44,
            overflowWrap: 'anywhere',
            '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
          }}
        >
          {selected?.label ?? label}
        </Button>
      )}
      <Menu
        anchorEl={trigger.current}
        open={compact && menuOpen}
        onClose={() => setMenuOpen(false)}
        disableScrollLock={Boolean(focusSection)}
        MenuListProps={{ id: `${id}-menu`, 'aria-labelledby': `${id}-button` }}
        PaperProps={{ sx: { maxWidth: 'calc(100vw - 32px)' } }}
        onTransitionExited={() => {
          const destination = pendingSection.current;

          pendingSection.current = undefined;

          if (destination !== undefined) {
            onSelect(destination);
            focusSection?.(destination);
          }
        }}
      >
        {items.map((item) => (
          <MenuItem
            key={item.id}
            role='menuitemradio'
            aria-checked={item.id === value}
            aria-controls={item.controls}
            disabled={item.disabled}
            selected={item.id === value}
            onClick={() => {
              setMenuOpen(false);
              if (focusSection) pendingSection.current = item.id;
              else onSelect(item.id);
            }}
            sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere', minHeight: 44 }}
          >
            {item.icon && <ListItemIcon>{item.icon}</ListItemIcon>}
            <ListItemText>{item.label}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}
