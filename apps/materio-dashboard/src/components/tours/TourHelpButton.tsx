'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { usePathname } from 'next/navigation';

import { createPortal } from 'react-dom';
import { Box, GlobalStyles, IconButton, Tooltip } from '@mui/material';

import { verticalLayoutClasses } from '@layouts/utils/layoutClasses';
import { useAuth } from '@/hooks/useAuth';

import { selectContextualTour, useAvailableTours } from './TourContext';

const useMeasureEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function TourHelpButton() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const tour = selectContextualTour(useAvailableTours(), pathname, loading ? null : user);
  const slot = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>();
  const dialog = tour?.dialog;

  useMeasureEffect(() => {
    const anchor = slot.current;

    if (!dialog || !anchor) return;

    function measure() {
      const rect = anchor?.getBoundingClientRect();

      if (rect) setPosition({ left: rect.left, top: rect.top });
    }

    measure();
    const observer = new ResizeObserver(measure);

    observer.observe(anchor.closest('header') ?? anchor);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [dialog]);

  if (!tour) return null;

  const button = (
    <Tooltip title='Iniciar guía'>
      <IconButton
        data-tour='screen-help'
        aria-label='Iniciar guía de esta pantalla'
        aria-disabled={tour.running || tour.loading}
        aria-busy={tour.loading}
        onClick={tour.start}
        sx={{
          width: 40,
          height: 40,
          color: 'text.secondary',
          '&:hover': { bgcolor: 'action.hover' },
          '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: 2 },
          ...(dialog && {
            position: 'fixed',
            ...position,
            bgcolor: 'background.paper',
            color: 'text.primary',
            '&:hover': { bgcolor: 'background.paper', color: 'primary.main' },
          }),
        }}
      >
        <i className='ri-question-line text-xl' aria-hidden />
      </IconButton>
    </Tooltip>
  );

  if (!dialog) return button;

  // A modal hides the layout from assistive technology and traps focus.
  // Keep the control in the dialog tree while placing it in the header slot.
  return (
    <>
      <GlobalStyles
        styles={{
          [`.${verticalLayoutClasses.header}:has([data-tour-dialog-slot])`]: { position: 'sticky', top: 0 },
        }}
      />
      <Box
        component='span'
        ref={slot}
        data-tour-dialog-slot
        aria-hidden
        sx={{ width: 40, height: 40, flexShrink: 0 }}
      />
      {position && createPortal(button, dialog)}
    </>
  );
}
