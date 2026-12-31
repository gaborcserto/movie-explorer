import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SearchResult } from '@movie-explorer/contracts';
import {
  FaChevronLeft,
  FaChevronRight,
  FaPause,
  FaPlay,
} from 'react-icons/fa6';
import type { KeyboardEvent, PointerEvent, TransitionEvent } from 'react';
import { Link } from 'react-router';

import { i18n } from '../../../i18n';
import { CardRating } from '../../../components/card';
import { mediaPath } from '../../../util/seriesRoutes';
import type { DiscoverSectionData } from '../useDiscoverSection';
import {
  FEATURED_AUTOPLAY_INTERVAL_MS,
  FEATURED_TRANSITION_DURATION_MS,
  FEATURED_TRANSITION_EASING,
  getFeaturedSlideIndex,
} from './motion';
import '../discover.scss';

function featuredTitle(
  item: SearchResult
): item is Extract<SearchResult, { mediaType: 'movie' | 'tv' }> {
  return item.mediaType === 'movie' || item.mediaType === 'tv';
}

type FeaturedPointer = {
  id: number;
  x: number;
  y: number;
};

type PendingNavigation = {
  index: number;
  direction?: -1 | 1;
};

function preloadFeaturedBackdrop(url: string) {
  const image = new Image();
  let resolveImage: (() => void) | undefined;
  const loaded = new Promise<void>((resolve) => {
    resolveImage = resolve;
  });
  image.onload = () => resolveImage?.();
  image.onerror = () => resolveImage?.();
  image.src = url;

  return image.complete ? undefined : loaded;
}

export default function FeaturedHero({
  data: { state },
}: {
  data: DiscoverSectionData;
}) {
  useTranslation();

  const [activeIndex, setActiveIndex] = useState(0);
  const [physicalIndex, setPhysicalIndex] = useState(1);
  const [transitionEnabled, setTransitionEnabled] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [failedImageKeys, setFailedImageKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [hiddenTab, setHiddenTab] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const visualRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<FeaturedPointer | undefined>(undefined);
  const horizontalDragRef = useRef(false);
  const pendingNavigationRef = useRef<PendingNavigation | undefined>(undefined);
  const navigationRequestRef = useRef(0);
  const reducedMotionRef = useRef(reducedMotion);

  const items = useMemo(
    () =>
      state.status === 'success'
        ? state.results
            .filter(featuredTitle)
            .filter((item) => item.backdropUrl)
            .slice(0, 5)
        : [],
    [state]
  );
  const itemCount = items.length;
  const selectedIndex = itemCount ? activeIndex % itemCount : 0;
  const slides =
    itemCount > 1 ? [items[itemCount - 1], ...items, items[0]] : items;
  const trackIndex = itemCount > 1 ? physicalIndex : 0;
  const shouldPause =
    userPaused || reducedMotion || !visible || hiddenTab || hovered || focused;

  const navigateTo = useCallback(
    (index: number, direction?: -1 | 1) => {
      if (itemCount < 2) {
        return;
      }

      const nextIndex = (index + itemCount) % itemCount;

      if (nextIndex === selectedIndex) {
        return;
      }

      if (transitioning) {
        pendingNavigationRef.current = { index: nextIndex, direction };

        return;
      }

      const requestId = navigationRequestRef.current + 1;
      navigationRequestRef.current = requestId;

      const startTransition = () => {
        if (requestId !== navigationRequestRef.current) {
          return;
        }

        let nextPhysicalIndex = nextIndex + 1;

        if (
          selectedIndex === 0 &&
          nextIndex === itemCount - 1 &&
          direction !== 1
        ) {
          nextPhysicalIndex = 0;
        } else if (
          selectedIndex === itemCount - 1 &&
          nextIndex === 0 &&
          direction !== -1
        ) {
          nextPhysicalIndex = itemCount + 1;
        }

        if (reducedMotionRef.current) {
          nextPhysicalIndex = nextIndex + 1;
        }

        setActiveIndex(nextIndex);
        setTransitionEnabled(!reducedMotionRef.current);
        setPhysicalIndex(nextPhysicalIndex);
        setTransitioning(!reducedMotionRef.current);
      };
      const { backdropUrl } = items[nextIndex];
      const loading = backdropUrl
        ? preloadFeaturedBackdrop(backdropUrl)
        : undefined;

      if (loading) {
        setTransitioning(true);
        loading.then(startTransition);
      } else {
        startTransition();
      }
    },
    [itemCount, items, selectedIndex, transitioning]
  );

  const showPrevious = useCallback(
    () => navigateTo(selectedIndex - 1, -1),
    [navigateTo, selectedIndex]
  );

  const showNext = useCallback(
    () => navigateTo(selectedIndex + 1, 1),
    [navigateTo, selectedIndex]
  );

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const pendingNavigation = pendingNavigationRef.current;

    if (transitioning || !pendingNavigation) {
      return;
    }

    pendingNavigationRef.current = undefined;
    navigateTo(pendingNavigation.index, pendingNavigation.direction);
  }, [navigateTo, transitioning]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }

    const { target } = event;
    const isCarouselControl =
      target instanceof Element &&
      target.closest('.discover-featured__navigation') !== null;

    if (target !== event.currentTarget && !isCarouselControl) {
      return;
    }

    event.preventDefault();

    if (event.key === 'ArrowLeft') {
      showPrevious();
    } else {
      showNext();
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as Element;

    if (target.closest('button')) {
      return;
    }

    pointerRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    horizontalDragRef.current = false;
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;

    if (!pointer || pointer.id !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - pointer.x;
    const deltaY = event.clientY - pointer.y;

    if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
      horizontalDragRef.current = true;
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    pointerRef.current = undefined;

    if (
      !pointer ||
      pointer.id !== event.pointerId ||
      !horizontalDragRef.current
    ) {
      return;
    }

    const deltaX = event.clientX - pointer.x;

    if (Math.abs(deltaX) > 40) {
      navigateTo(selectedIndex + (deltaX < 0 ? 1 : -1), deltaX < 0 ? 1 : -1);
    }
  };

  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== 'transform'
    ) {
      return;
    }

    if (physicalIndex === 0) {
      setTransitionEnabled(false);
      setPhysicalIndex(itemCount);
    } else if (physicalIndex === itemCount + 1) {
      setTransitionEnabled(false);
      setPhysicalIndex(1);
    }

    setTransitioning(false);
  };

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return () => {};
    }

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updatePreference = () => setReducedMotion(preference.matches);
    updatePreference();
    preference.addEventListener('change', updatePreference);

    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    const visual = visualRef.current;

    if (!visual || typeof IntersectionObserver === 'undefined') {
      return () => {};
    }

    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
    });
    observer.observe(visual);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateVisibility = () => setHiddenTab(document.hidden);
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);

    return () =>
      document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useEffect(() => {
    if (reducedMotion && transitioning) {
      const frame = window.requestAnimationFrame(() => {
        setTransitionEnabled(false);
        setPhysicalIndex(selectedIndex + 1);
        setTransitioning(false);
      });

      return () => window.cancelAnimationFrame(frame);
    }

    return () => {};
  }, [reducedMotion, selectedIndex, transitioning]);

  useEffect(() => {
    if (itemCount < 2 || shouldPause || transitioning) {
      return () => {};
    }

    const timer = window.setTimeout(showNext, FEATURED_AUTOPLAY_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [itemCount, selectedIndex, shouldPause, showNext, transitioning]);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Focusable carousel region handles its own arrow-key navigation.
    <section
      className="discover-featured"
      aria-label={i18n.t('ui.featured_trending_title')}
      aria-roledescription="carousel"
      tabIndex={itemCount > 1 ? 0 : undefined}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        pointerRef.current = undefined;
      }}
      onClickCapture={(event) => {
        if (horizontalDragRef.current) {
          event.preventDefault();
          event.stopPropagation();
          horizontalDragRef.current = false;
        }
      }}
    >
      <div className="discover-featured__viewport" ref={visualRef}>
        <div
          className={`discover-featured__track${transitionEnabled ? ' discover-featured__track--animated' : ''}`}
          style={{
            width: `${slides.length * 100}%`,
            transform: `translate3d(-${(trackIndex * 100) / slides.length}%, 0, 0)`,
            transitionDuration: `${FEATURED_TRANSITION_DURATION_MS}ms`,
            transitionTimingFunction: FEATURED_TRANSITION_EASING,
          }}
          onTransitionEnd={handleTransitionEnd}
        >
          {slides.map((entry, index) => {
            if (!entry) {
              return null;
            }

            const isClone =
              itemCount > 1 && (index === 0 || index === itemCount + 1);
            const slideIndex =
              itemCount > 1 ? getFeaturedSlideIndex(index, itemCount) : index;
            const isActive = !isClone && slideIndex === selectedIndex;
            const isNearActive =
              isActive ||
              slideIndex === (selectedIndex + 1) % itemCount ||
              slideIndex === (selectedIndex - 1 + itemCount) % itemCount;
            const itemKey = `${entry.mediaType}:${entry.id}`;
            const imageUrl =
              isNearActive && !failedImageKeys.has(itemKey)
                ? entry.backdropUrl
                : undefined;

            return (
              <article
                key={`${itemKey}${isClone ? `-clone-${index}` : ''}`}
                className="discover-featured__slide"
                aria-hidden={!isActive}
                style={{ flex: `0 0 ${100 / slides.length}%` }}
              >
                <div className="discover-featured__visual" aria-hidden="true">
                  {imageUrl && (
                    <img
                      className="discover-featured__image"
                      src={imageUrl}
                      alt=""
                      loading={isNearActive ? 'eager' : 'lazy'}
                      fetchPriority={isActive ? 'high' : 'auto'}
                      onError={() => {
                        setFailedImageKeys((previous) => {
                          const next = new Set(previous);
                          next.add(itemKey);

                          return next;
                        });
                      }}
                    />
                  )}
                </div>
                <div className="discover-featured__content">
                  <p className="discover-featured__type">
                    {entry.mediaType === 'movie'
                      ? i18n.t('ui.movie')
                      : i18n.t('ui.series')}{' '}
                    {i18n.t('messages.nowTrending')}
                  </p>
                  <h2>{entry.title}</h2>
                  <div className="discover-featured__metadata">
                    {(entry.mediaType === 'movie'
                      ? entry.releaseDate
                      : entry.firstAirDate) && (
                      <span>
                        {(entry.mediaType === 'movie'
                          ? entry.releaseDate
                          : entry.firstAirDate
                        )?.slice(0, 4)}
                      </span>
                    )}
                    <CardRating
                      rating={entry.rating}
                      className="discover-featured__rating"
                    />
                  </div>
                  <p className="discover-featured__overview">
                    {entry.description?.trim() ||
                      i18n.t('ui.discover_a_story_worth_watching')}
                  </p>
                  <Link
                    className="discover-featured__link"
                    to={mediaPath(entry.mediaType, entry.id)}
                    tabIndex={isActive ? undefined : -1}
                  >
                    {i18n.t('ui.explore_title')}{' '}
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      {itemCount === 0 && (
        <div className="discover-featured__content">
          <h2>{i18n.t('ui.find_your_next_favorite')}</h2>
          <p className="discover-featured__overview">
            {i18n.t(
              'ui.explore_movies_series_and_the_people_who_bring_them_to_life'
            )}
          </p>
          <Link className="discover-featured__link" to="/search">
            {i18n.t('ui.browse_titles')} <span aria-hidden="true">→</span>
          </Link>
        </div>
      )}
      {itemCount > 1 && (
        <div
          className="discover-featured__navigation"
          role="group"
          aria-label={i18n.t('ui.featured_titles')}
        >
          <button
            type="button"
            className="lightbox-control"
            aria-label={i18n.t('ui.previous_featured_title')}
            onClick={showPrevious}
          >
            <FaChevronLeft aria-hidden="true" focusable="false" />
          </button>
          <div
            className="discover-featured__indicators"
            role="group"
            aria-label={i18n.t('ui.choose_featured_title')}
          >
            {items.map((entry, index) => (
              <button
                key={`${entry.mediaType}:${entry.id}`}
                type="button"
                aria-label={i18n.t('messages.showTitle', {
                  title: entry.title,
                })}
                aria-current={selectedIndex === index ? 'true' : undefined}
                onClick={() => navigateTo(index)}
              />
            ))}
          </div>
          <button
            type="button"
            className="lightbox-control"
            aria-label={i18n.t('ui.next_featured_title')}
            onClick={showNext}
          >
            <FaChevronRight aria-hidden="true" focusable="false" />
          </button>
          {!reducedMotion && (
            <button
              type="button"
              className="discover-featured__motion-control lightbox-control"
              aria-label={i18n.t(
                userPaused
                  ? 'ui.resume_featured_movement'
                  : 'ui.pause_featured_movement'
              )}
              onClick={() => setUserPaused((paused) => !paused)}
            >
              {userPaused ? (
                <FaPlay aria-hidden="true" />
              ) : (
                <FaPause aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
