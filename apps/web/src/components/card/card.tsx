import { useTranslation } from 'react-i18next';
import { FaStar } from 'react-icons/fa6';
import { Link, useSearchParams } from 'react-router';
import type { MovieSummary } from '@movie-explorer/contracts';

import { i18n } from '../../i18n';
import MovieImage from '../utility/customImage';
import { getPosterDisplaySrcSet } from '../../util/imageSizing';
import PersonalLibraryActions from '../../features/library/personalLibraryActions';
import type { LibraryMediaType } from '../../features/library/libraryItems';
import './card.scss';

export function CardRating({
  rating,
  className = 'card__subtitle card__rating',
}: {
  rating: number | null | undefined;
  className?: string;
}) {
  useTranslation();

  if (
    typeof rating !== 'number' ||
    !Number.isFinite(rating) ||
    rating <= 0 ||
    rating > 10
  ) {
    return null;
  }

  const score = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);

  return (
    <p className={`${className} tmdb-rating`}>
      <FaStar aria-hidden="true" />
      <span className="visually-hidden">
        {i18n.t('messages.cardRating', { score })}
      </span>
      <span aria-hidden="true">{score}</span>
    </p>
  );
}

export type CardHeadingLevel = 2 | 3 | 4;

interface CardProps {
  movie: Pick<
    MovieSummary,
    'id' | 'title' | 'releaseDate' | 'posterUrl' | 'posterSrcSet' | 'rating'
  >;
  loading?: 'lazy' | 'eager';
  destination?: string;
  subtitle?: string;
  displayDate?: string;
  libraryMedia?: { mediaType: LibraryMediaType; firstAirDate?: string | null };
  rating?: number | null;
  onLibraryMembershipRemoved?: () => void;
  // Set by the section that renders the card so the title continues its outline.
  headingLevel?: CardHeadingLevel;
}

const cardHeadingTags = {
  2: 'h2',
  3: 'h3',
  4: 'h4',
} as const;

function Card({
  movie,
  loading = 'lazy',
  destination,
  subtitle,
  displayDate,
  libraryMedia,
  rating = movie.rating,
  onLibraryMembershipRemoved,
  headingLevel = 3,
}: CardProps) {
  useTranslation();

  const TitleTag = cardHeadingTags[headingLevel];
  const { id, title, releaseDate, posterUrl, posterSrcSet } = movie;
  const [searchParams] = useSearchParams();

  const releaseYear = (displayDate ?? releaseDate)?.substring(0, 4);
  const movieUrl = `/movie/${id}${
    searchParams.size ? `?${searchParams.toString()}` : ''
  }`;

  return (
    <article className="card">
      <div className="card__image__wrapper">
        {/* The adjacent title link already names the card. */}
        <MovieImage
          src={posterUrl}
          srcSet={getPosterDisplaySrcSet(posterUrl, posterSrcSet)}
          sizes={loading === 'lazy' ? 'auto, 300px' : '300px'}
          loading={loading}
          alt=""
          className="card__image"
        />
      </div>
      {/* DOM order matches the visual order and keyboard focus: Library actions, rating and metadata, then the title link. */}
      <div className="card__footer">
        <div className="card__metadata-row">
          {libraryMedia && (
            <PersonalLibraryActions
              mediaType={libraryMedia.mediaType}
              id={id}
              title={title}
              posterUrl={posterUrl}
              releaseDate={releaseDate}
              firstAirDate={libraryMedia.firstAirDate}
              rating={rating}
              presentation="compact"
              onMembershipRemoved={onLibraryMembershipRemoved}
            />
          )}
          {releaseYear && <p className="card__date">{releaseYear}</p>}
        </div>
        <div className="card__details">
          <CardRating rating={rating} className="card__rating" />
          {subtitle && <p className="card__subtitle">{subtitle}</p>}
        </div>
        <TitleTag className="card__title">
          <Link to={destination ?? movieUrl} className="card__link">
            {title}
          </Link>
        </TitleTag>
      </div>
    </article>
  );
}

export default Card;
