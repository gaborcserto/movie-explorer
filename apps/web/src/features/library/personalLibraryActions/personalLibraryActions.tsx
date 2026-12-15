import { useTranslation } from 'react-i18next';
import type { MouseEvent } from 'react';
import {
  FaCircleCheck,
  FaHeart,
  FaRegCircleCheck,
  FaRegHeart,
  FaBookmark,
  FaRegBookmark,
} from 'react-icons/fa6';
import type { IconType } from 'react-icons';
import { useStore } from 'zustand';

import { i18n } from '../../../i18n';
import { mediaKey } from '../libraryItems';
import type {
  LibraryCollection,
  LibraryMedia,
  LibraryMediaType,
} from '../libraryItems';
import { selectLibraryMembership, useLibraryStore } from '../libraryStore';
import TooltipButton from '../../../components/tooltip';
import './personalLibraryActions.scss';

interface ActionDefinition {
  collection: LibraryCollection;
  inactiveIcon: IconType;
  activeIcon: IconType;
  tooltipAlign: 'start' | 'center' | 'end';
  addTooltip: string;
  removeTooltip: string;
}

// Accessible names stay fixed; aria-pressed communicates the toggle state, and
// the tooltip describes the action the next activation will perform.
const actions: ActionDefinition[] = [
  {
    collection: 'watched',
    inactiveIcon: FaRegCircleCheck,
    activeIcon: FaCircleCheck,
    tooltipAlign: 'start',
    get addTooltip() {
      return i18n.t('ui.mark_as_watched');
    },
    get removeTooltip() {
      return i18n.t('ui.mark_as_not_watched');
    },
  },
  {
    collection: 'favorites',
    inactiveIcon: FaRegHeart,
    activeIcon: FaHeart,
    tooltipAlign: 'center',
    get addTooltip() {
      return i18n.t('ui.add_to_favorites');
    },
    get removeTooltip() {
      return i18n.t('ui.remove_from_favorites');
    },
  },
  {
    collection: 'watchlist',
    inactiveIcon: FaRegBookmark,
    activeIcon: FaBookmark,
    tooltipAlign: 'end',
    get addTooltip() {
      return i18n.t('ui.add_to_watchlist');
    },
    get removeTooltip() {
      return i18n.t('ui.remove_from_watchlist');
    },
  },
];

const actionLabels: Record<LibraryCollection, string> = {
  get watchlist() {
    return i18n.t('ui.watchlist');
  },
  get watched() {
    return i18n.t('ui.watched');
  },
  get favorites() {
    return i18n.t('ui.favorites');
  },
};

export interface PersonalLibraryActionsProps {
  mediaType: LibraryMediaType;
  id: number;
  title: string;
  posterUrl?: string | null;
  year?: number;
  presentation?: 'compact' | 'expanded';
  releaseDate?: string;
  firstAirDate?: string | null;
  rating?: number | null;
  onMembershipRemoved?: () => void;
}

export default function PersonalLibraryActions({
  mediaType,
  id,
  title,
  posterUrl,
  year,
  presentation = 'compact',
  releaseDate,
  firstAirDate,
  rating,
  onMembershipRemoved,
}: PersonalLibraryActionsProps) {
  useTranslation();

  const key = mediaKey(mediaType, id);
  const details = { rating };
  const media: LibraryMedia =
    mediaType === 'movie'
      ? {
          mediaType,
          id,
          title,
          posterUrl,
          releaseDate: releaseDate ?? (year ? `${year}` : undefined),
          ...details,
        }
      : {
          mediaType,
          id,
          title,
          posterUrl,
          firstAirDate: firstAirDate ?? (year ? `${year}` : undefined),
          ...details,
        };

  const toggle = useLibraryStore((state) => state.toggle);
  const isWatched = useStore(
    useLibraryStore,
    selectLibraryMembership(key, 'watched')
  );
  const isFavorite = useStore(
    useLibraryStore,
    selectLibraryMembership(key, 'favorites')
  );
  const isWatchlisted = useStore(
    useLibraryStore,
    selectLibraryMembership(key, 'watchlist')
  );
  const memberships = [isWatched, isFavorite, isWatchlisted];

  const handleToggle = (
    event: MouseEvent<HTMLButtonElement>,
    collection: LibraryCollection,
    isActive: boolean
  ) => {
    event.stopPropagation();
    toggle(media, collection);

    if (isActive) {
      onMembershipRemoved?.();
    }
  };

  return (
    <div
      role="group"
      className={`personal-library-actions personal-library-actions--${presentation}`}
      aria-label={i18n.t('messages.libraryActions', { title })}
    >
      {actions.map(
        (
          {
            collection,
            inactiveIcon,
            activeIcon,
            tooltipAlign,
            addTooltip,
            removeTooltip,
          },
          index
        ) => {
          const isActive = memberships[index];
          const Icon = isActive ? activeIcon : inactiveIcon;

          return (
            <TooltipButton
              key={collection}
              className="personal-library-actions__button"
              aria-label={i18n.t('messages.libraryToggle', {
                label: actionLabels[collection],
                title,
              })}
              aria-pressed={isActive}
              tooltip={isActive ? removeTooltip : addTooltip}
              tooltipAlign={tooltipAlign}
              onClick={(event) => handleToggle(event, collection, isActive)}
            >
              <Icon aria-hidden="true" focusable="false" />
              {presentation === 'expanded' && (
                <span className="personal-library-actions__label">
                  {actionLabels[collection]}
                </span>
              )}
            </TooltipButton>
          );
        }
      )}
    </div>
  );
}
