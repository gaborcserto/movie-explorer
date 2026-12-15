import { useTranslation } from 'react-i18next';
import type {
  MovieDetails,
  MovieSection,
  WatchProvider,
  Ratings,
} from '@movie-explorer/contracts';

import { genreLabel } from '../../i18n/labels';
import { i18n } from '../../i18n';
import DetailsRatings from './ratings';
import DetailRecommendations from '../detailRecommendations';
import { SectionRecovery } from './recovery';
import { MediaSection } from './media';
import HeroImage from '../heroImage';
import MovieMetadata from './metadata';
import { MovieCredits } from './credits';
import { DetailsHeroFrame, DetailsLowerLayout } from './detailsPageLayout';
import './media/media.scss';
import WatchProviders from './watchProviders';
import type useWatchProvidersResource from './watchProviders/useWatchProvidersResource';
import PersonalLibraryActions from '../../features/library/personalLibraryActions';

interface DetailsProps {
  movieData: MovieDetails;
  watchProviders?: WatchProvider[];
  providerResource?: ReturnType<typeof useWatchProvidersResource>;
  ratings?: Ratings;
  ratingsLoading?: boolean;
}

interface LowerDetailsProps {
  movieData: MovieDetails;
  recoverSection?: (
    section: MovieSection,
    signal: AbortSignal
  ) => Promise<void>;
}

export function DetailsHero({
  movieData,
  watchProviders = [],
  providerResource,
  ratings,
  ratingsLoading,
}: DetailsProps) {
  useTranslation();

  const {
    title,
    releaseDate,
    posterUrl,
    posterSrcSet,
    posterPreviewUrl,
    posters = [],
    genres,
    rating,
    runtimeMinutes,
  } = movieData;
  const releaseYear = releaseDate ? /^\d{4}/.exec(releaseDate)?.[0] : undefined;
  const genresData = genres.map((genre) => genre.trim()).filter(Boolean);
  const hasRuntime =
    runtimeMinutes !== undefined &&
    Number.isFinite(runtimeMinutes) &&
    runtimeMinutes > 0;

  return (
    <DetailsHeroFrame
      title={title}
      image={
        <HeroImage
          key={movieData.id}
          src={posterUrl}
          srcSet={posterSrcSet}
          previewSrc={posterPreviewUrl}
          photos={posters.map((poster, index) => ({
            ...poster,
            alt:
              poster.alt ??
              i18n.t('messages.posterNumber', { number: index + 1, title }),
          }))}
          sizes="(max-width: 767.98px) min(320px, calc(100vw - 52px)), (max-width: 991.98px) 260px, 320px"
          alt={title}
          title={title}
          actionLabel={i18n.t('messages.openPosters', { title })}
          className="movie-details__image"
        />
      }
      rating={
        <DetailsRatings
          tmdb={rating !== undefined && rating > 0 ? rating : null}
          value={ratings}
          loading={ratingsLoading}
        />
      }
    >
      {genresData.length > 0 && (
        <div className="movie-details__genre">
          {genresData.map(genreLabel).join(', ')}
        </div>
      )}
      <div className="movie-details__facts-actions">
        {(releaseYear || hasRuntime) && (
          <div className="movie-details__data">
            {releaseYear && <span>{releaseYear}</span>}
            {hasRuntime && (
              <span>
                {runtimeMinutes} {i18n.t('messages.minuteUnit')}
              </span>
            )}
          </div>
        )}
        <PersonalLibraryActions
          mediaType="movie"
          id={movieData.id}
          title={title}
          posterUrl={posterUrl}
          releaseDate={releaseDate}
          rating={movieData.rating}
          presentation="expanded"
        />
      </div>
      {movieData.description?.trim() && (
        <section className="movie-details__section">
          <h2 className="movie-details__section-title">
            {i18n.t('ui.overview')}
          </h2>
          <p className="movie-details__overview">{movieData.description}</p>
        </section>
      )}
      <MovieMetadata movie={movieData} />
      <WatchProviders providers={watchProviders} resource={providerResource} />
    </DetailsHeroFrame>
  );
}

export function DetailsLowerContent({
  movieData,
  recoverSection,
}: LowerDetailsProps) {
  useTranslation();

  const {
    title,
    photos = [],
    backdrops = photos,
    posters = [],
    videos = [],
  } = movieData;
  const visiblePhotos = backdrops.filter((photo) => photo.fullUrl?.trim());

  const recover = (section: MovieSection) => (signal: AbortSignal) =>
    recoverSection
      ? recoverSection(section, signal)
      : Promise.reject(new Error(i18n.t('ui.recovery_unavailable')));

  return (
    <DetailsLowerLayout>
      <MovieCredits movieData={movieData} recover={recover('credits')} />

      <MediaSection
        title={title}
        resetKey={movieData.id}
        backdrops={visiblePhotos}
        posters={posters}
        videos={videos}
        availability={{
          backdrops: movieData.sections?.photos,
          posters: movieData.sections?.posters,
          videos: movieData.sections?.videos,
        }}
        backdropsRecovery={
          <SectionRecovery
            label={i18n.t('ui.backdrops')}
            availability={movieData.sections?.photos}
            recover={recover('photos')}
          />
        }
        postersRecovery={
          <SectionRecovery
            label={i18n.t('ui.posters')}
            availability={movieData.sections?.posters}
            recover={recover('posters')}
          />
        }
        videosRecovery={
          <SectionRecovery
            label={i18n.t('ui.videos')}
            availability={movieData.sections?.videos}
            recover={recover('videos')}
          />
        }
      />
      <DetailRecommendations resource="movies" id={movieData.id} />
    </DetailsLowerLayout>
  );
}

export default DetailsHero;
