'use client';

import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';

import ResponsiveNavigation from './ResponsiveNavigation';
import type { NavigationItem } from './ResponsiveNavigation';

export function getScrollRoot(element: HTMLElement) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/^(auto|scroll|overlay)$/.test(getComputedStyle(parent).overflowY) && parent !== document.scrollingElement) {
      return parent;
    }
  }

  return null;
}

function getViewport(root: HTMLElement | null) {
  return root
    ? {
        top: root.getBoundingClientRect().top + root.clientTop,
        height: root.clientHeight,
        scroll: root.scrollTop,
        limit: root.scrollHeight - root.clientHeight,
      }
    : {
        top: 0,
        height: window.innerHeight,
        scroll: window.scrollY,
        limit: (document.scrollingElement?.scrollHeight ?? window.innerHeight) - window.innerHeight,
      };
}

function getScrollMargin(section: HTMLElement) {
  return Number.parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
}

export default function SectionNavigation({
  label,
  items,
  responsive = false,
  heading,
  tourTarget,
  tourControlsTarget,
}: {
  label: string;
  items: readonly NavigationItem[];
  responsive?: boolean;
  tourTarget?: string;
  tourControlsTarget?: string;
  heading?: (item: NavigationItem | undefined) => ReactNode;
}) {
  const nav = useRef<HTMLElement>(null);
  const navigationFrame = useRef(0);
  const destination = useRef<{ section: HTMLElement; sectionTop: number; top: number; arrived: boolean } | null>(null);
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const bar = nav.current;

    if (!bar) return;
    const root = getScrollRoot(bar);
    const scroller = root ?? window;
    const scrollEvents = root ?? document;
    const sections = items.map(({ id }) => document.getElementById(id)).filter((section) => section !== null);
    let frame = 0;

    const update = () => {
      frame = 0;
      if (navigationFrame.current) return;

      const viewport = getViewport(root);
      const requested = destination.current;

      if (requested) {
        const sectionTop = requested.section.getBoundingClientRect().top - viewport.top + viewport.scroll;
        const layoutChanged = Math.abs(sectionTop - requested.sectionTop) > 1;

        // Keep the requested link active during smooth scrolling and at a clamped destination.
        if (!layoutChanged && Math.abs(viewport.scroll - requested.top) <= 1) {
          requested.arrived = true;

          return;
        }

        if (!layoutChanged && !requested.arrived) return;
        destination.current = null;
      }

      const boundary = Math.max(viewport.top, bar.getBoundingClientRect().bottom) + 2;
      const last = sections.at(-1);
      const atEnd = viewport.limit > 1 && viewport.scroll >= viewport.limit - 1;

      const reached = sections
        .filter((section) => section.getBoundingClientRect().top <= boundary + getScrollMargin(section))
        .at(-1);

      const row =
        atEnd && last && last.getBoundingClientRect().top < viewport.top + viewport.height
          ? last
          : (reached ?? sections[0]);

      if (!row) return;

      const rowTop = row.getBoundingClientRect().top;

      const rowIds = sections
        .filter((section) => Math.abs(section.getBoundingClientRect().top - rowTop) <= 1)
        .map((section) => section.id);

      setActive((current) => (current && rowIds.includes(current) ? current : rowIds[0]));
    };

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function finishScroll() {
      const requested = destination.current;

      if (requested && Math.abs(getViewport(root).scroll - requested.top) > 1) {
        destination.current = null;
        schedule();
      }
    }

    scroller.addEventListener('scroll', schedule, { passive: true });
    scrollEvents.addEventListener('scrollend', finishScroll);
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);

    observer.observe(bar);
    if (root) observer.observe(root);
    sections.forEach((section) => observer.observe(section));
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(navigationFrame.current);
      navigationFrame.current = 0;
      observer.disconnect();
      scroller.removeEventListener('scroll', schedule);
      scrollEvents.removeEventListener('scrollend', finishScroll);
      window.removeEventListener('resize', schedule);
    };
  }, [items]);

  function goTo(id: string) {
    const bar = nav.current;
    const section = document.getElementById(id);

    if (!bar || !section) return;

    setActive(id);

    function scrollToSection(bar: HTMLElement, section: HTMLElement) {
      const root = getScrollRoot(bar);
      const viewport = getViewport(root);
      const stickyTop = Number.parseFloat(getComputedStyle(bar).top) || 0;
      const sectionTop = section.getBoundingClientRect().top - viewport.top + viewport.scroll;
      const offset = bar.offsetHeight + stickyTop + getScrollMargin(section);
      const top = Math.max(0, Math.min(viewport.limit, sectionTop - offset));
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      const arrived = Math.abs(top - viewport.scroll) <= 1;

      destination.current = { section, sectionTop, top, arrived };
      if (!arrived) (root ?? window).scrollTo({ top, behavior });
    }

    if (heading) {
      // The new title can wrap, so use its rendered height for the scroll offset.
      cancelAnimationFrame(navigationFrame.current);
      navigationFrame.current = requestAnimationFrame(() => {
        navigationFrame.current = 0;
        scrollToSection(bar, section);
      });
    } else {
      scrollToSection(bar, section);
    }
  }

  function focusSection(id: string) {
    document.getElementById(id)?.focus({ preventScroll: true });
  }

  function followLink(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !document.getElementById(id)) return;
    event.preventDefault();
    focusSection(id);
    goTo(id);
  }

  const navigationItems = items.map(({ id, label: itemLabel, icon, disabled }) => (
    <ButtonBase
      key={id}
      component='a'
      href={`#${id}`}
      disabled={disabled}
      aria-current={active === id ? 'location' : undefined}
      onClick={(event) => followLink(event, id)}
      sx={{
        gap: 1,
        minHeight: 48,
        maxWidth: '100%',
        flexShrink: responsive ? 0 : undefined,
        px: { xs: 2, sm: 4 },
        py: 1,
        color: 'text.secondary',
        typography: 'button',
        overflowWrap: 'anywhere',
        borderBottom: '2px solid transparent',
        '&[aria-current]': { color: 'primary.main', borderColor: 'primary.main' },
        '&:hover': { bgcolor: 'action.hover' },
        '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
      }}
    >
      {icon}
      <span>{itemLabel}</span>
    </ButtonBase>
  ));

  return (
    <Box
      component='nav'
      data-tour={tourTarget}
      aria-label={label}
      ref={nav}
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 1,
        bgcolor: heading ? 'background.paper' : 'background.default',
        ...(heading && { backgroundImage: 'none', boxShadow: 1 }),
        borderBottom: 1,
        borderColor: 'divider',
        minWidth: 0,
      }}
    >
      {heading?.(items.find(({ id }) => id === active))}
      {responsive ? (
        <ResponsiveNavigation
          label={label}
          items={items.map((item) => ({ ...item, controls: item.id }))}
          value={active}
          onSelect={goTo}
          focusSection={focusSection}
          tourTarget={tourControlsTarget}
        >
          <Box sx={{ display: 'flex', whiteSpace: 'nowrap' }}>{navigationItems}</Box>
        </ResponsiveNavigation>
      ) : (
        <Box data-tour={tourControlsTarget} sx={{ display: 'flex', flexWrap: 'wrap' }}>
          {navigationItems}
        </Box>
      )}
    </Box>
  );
}
