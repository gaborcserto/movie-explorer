import type { ReactNode, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa6';

import { i18n } from '../../i18n';
import './cardCarousel.scss';

interface CardCarouselControlsProps {
  title: string;
  viewportId: string;
  edges: { start: boolean; end: boolean };
  onScroll: (direction: number) => void;
}

export function CardCarouselControls({
  title,
  viewportId,
  edges,
  onScroll,
}: CardCarouselControlsProps) {
  useTranslation();

  return (
    <div className="card-carousel__controls">
      <button
        type="button"
        className="lightbox-control"
        aria-label={i18n.t('messages.previousTitle', { title })}
        aria-controls={viewportId}
        disabled={edges.start}
        onClick={() => onScroll(-1)}
      >
        <FaChevronLeft aria-hidden="true" />
      </button>
      <button
        type="button"
        className="lightbox-control"
        aria-label={i18n.t('messages.nextTitle', { title })}
        aria-controls={viewportId}
        disabled={edges.end}
        onClick={() => onScroll(1)}
      >
        <FaChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}

interface CardCarouselViewportProps {
  id: string;
  label: string;
  viewportRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  children: ReactNode;
}

export function CardCarouselViewport({
  id,
  label,
  viewportRef,
  onScroll,
  children,
}: CardCarouselViewportProps) {
  return (
    <div
      ref={viewportRef}
      className="card-carousel__viewport"
      id={id}
      role="region"
      aria-label={label}
      onScroll={onScroll}
    >
      <div className="list__items">{children}</div>
    </div>
  );
}
