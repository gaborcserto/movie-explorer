import { useCallback, useLayoutEffect, useRef, useState } from 'react';

// Scrolls by one visible page, including the gap between cards.
function scrollByPage(viewport: HTMLElement, direction: number) {
  const styles = window.getComputedStyle(viewport);
  const track = viewport.querySelector('.list__items');
  const gap = track
    ? parseFloat(window.getComputedStyle(track).columnGap) || 0
    : 0;
  const contentWidth =
    viewport.clientWidth -
    (parseFloat(styles.paddingLeft) || 0) -
    (parseFloat(styles.paddingRight) || 0);

  viewport.scrollBy({
    left: (contentWidth + gap) * direction,
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
  });
}

interface CarouselState {
  overflowing: boolean;
  edges: { start: boolean; end: boolean };
}

// Measures whether the cards overflow the scrollport and whether it is at either edge.
export default function useCardCarousel() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<CarouselState>({
    overflowing: false,
    edges: { start: true, end: true },
  });

  const measure = useCallback(() => {
    const viewport = viewportRef.current;

    if (viewport) {
      const next: CarouselState = {
        overflowing: viewport.scrollWidth - viewport.clientWidth > 1,
        edges: {
          start: viewport.scrollLeft <= 1,
          end:
            viewport.scrollLeft + viewport.clientWidth >=
            viewport.scrollWidth - 1,
        },
      };
      setState((previous) =>
        previous.overflowing === next.overflowing &&
        previous.edges.start === next.edges.start &&
        previous.edges.end === next.edges.end
          ? previous
          : next
      );
    }
  }, []);

  // Card count, loaded content and skeletons change the scrollable width, so each
  // commit re-measures. The observer follows the viewport and its track when either resizes.
  useLayoutEffect(() => {
    measure();
    const viewport = viewportRef.current;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(measure);

    if (viewport) {
      observer?.observe(viewport);

      if (viewport.firstElementChild) {
        observer?.observe(viewport.firstElementChild);
      }
    }

    return () => observer?.disconnect();
  });

  const scroll = (direction: number) => {
    const viewport = viewportRef.current;

    if (viewport) {
      scrollByPage(viewport, direction);
    }
  };

  return {
    viewportRef,
    overflowing: state.overflowing,
    edges: state.edges,
    measure,
    scroll,
  };
}
