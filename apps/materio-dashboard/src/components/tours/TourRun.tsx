'use client';

import { useEffect } from 'react';

import GlobalStyles from '@mui/material/GlobalStyles';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';

import { getTourSteps } from './tour-registry';
import type { TourId } from './tour-registry';

export type TourRunProps = {
  id: TourId;
  onFinish: (completed: boolean) => void;
};

export function TourRun({ id, onFinish }: TourRunProps) {
  useEffect(() => {
    const steps = getTourSteps(id);

    if (!steps.length) {
      onFinish(false);

      return;
    }

    let interrupted = false;

    const instance = driver({
      steps,
      animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      duration: 160,
      overlayOpacity: 0.52,
      stagePadding: 5,
      stageRadius: 8,
      allowPageInteraction: false,
      disableActiveInteraction: true,
      overlayClickBehavior: 'none',
      popoverClass: 'sigad-tour',
      showProgress: true,
      progressText: 'Paso {{current}} de {{total}}',
      prevBtnText: 'Anterior',
      nextBtnText: 'Siguiente',
      doneBtnText: 'Finalizar',
      closeBtnLabel: 'Omitir guía',
      onPopoverRender: ({ wrapper, closeButton, progress }) => {
        wrapper.setAttribute('aria-modal', 'true');
        closeButton.textContent = 'Omitir';
        progress.setAttribute('aria-live', 'polite');
      },
      onPopoverPositioned: ({ wrapper }) => {
        const margin = 8;
        const rect = wrapper.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        const left = Math.max(margin, Math.min(rect.left, clientWidth - rect.width - margin));
        const top = Math.max(margin, Math.min(rect.top, clientHeight - rect.height - margin));

        if (left !== rect.left) {
          wrapper.style.left = `${left}px`;
          wrapper.style.right = 'auto';
        }

        if (top !== rect.top) {
          wrapper.style.top = `${top}px`;
          wrapper.style.bottom = 'auto';
        }
      },
      onElementMissing: (_, __, { driver: active }) => {
        if (active.hasNextStep()) active.moveNext();
        else active.destroy();
      },
      onDestroyed: (_, __, { reason }) => {
        if (!interrupted) onFinish(reason === 'done');
      },
    });

    instance.drive();

    return () => {
      interrupted = true;
      instance.destroy();
    };
  }, [id, onFinish]);

  return (
    <GlobalStyles
      styles={(theme) => {
        const palette = (theme.vars ?? theme).palette;

        return {
          '.driver-popover.sigad-tour': {
            fontFamily: theme.typography.fontFamily,
            backgroundColor: palette.background.paper,
            color: palette.text.primary,
            border: `1px solid ${palette.divider}`,
            borderRadius: theme.shape.borderRadius * 2,
            boxShadow: theme.shadows[8],
            width: 'min(360px, calc(100% - 32px))',
            minWidth: 0,
            maxWidth: 'none',
            maxHeight: 'calc(100dvh - 32px)',
            overflowY: 'auto',
            padding: theme.spacing(2.5),
            overflowWrap: 'anywhere',
            '& .driver-popover-title': { ...theme.typography.h6, paddingInlineEnd: '4.5rem' },
            '& .driver-popover-description': { ...theme.typography.body2, color: palette.text.secondary },
            '& .driver-popover-arrow': { display: 'none' },
            '& .driver-popover-close-btn': {
              ...theme.typography.button,
              top: theme.spacing(1),
              right: theme.spacing(1),
              width: 'auto',
              height: 'auto',
            },
            '& .driver-popover-footer': { flexWrap: 'wrap', gap: theme.spacing(1) },
            '& .driver-popover-progress-text': { ...theme.typography.caption, color: palette.text.secondary },
            '& .driver-popover-navigation-btns': { display: 'flex', flexWrap: 'wrap', gap: theme.spacing(0.5) },
            '& .driver-popover-navigation-btns button': { marginInlineStart: 0 },
            '& .driver-popover-footer-btn, & .driver-popover-close-btn': {
              ...theme.typography.button,
              boxSizing: 'border-box',
              borderRadius: theme.shape.borderRadius,
              padding: theme.spacing(0.5, 1),
              minHeight: 44,
              color: palette.text.primary,
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              '&:hover': { backgroundColor: palette.action.hover },
              '&:focus-visible': { outline: `2px solid ${palette.text.primary}`, outlineOffset: 2 },
            },
            '& .driver-popover-next-btn, & .driver-popover-next-btn:hover': {
              backgroundColor: palette.primary.main,
              color: palette.primary.contrastText,
              '[data-mui-color-scheme="dark"] &': { color: palette.background.default },
            },
            '& .driver-popover-btn-disabled': { opacity: 0.5 },
          },
          '.driver-active .driver-active-element[data-tour]': {
            outline: `2px solid ${palette.primary.light}`,
            outlineOffset: '-2px',
          },
        };
      }}
    />
  );
}
