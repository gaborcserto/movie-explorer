import { useTranslation } from 'react-i18next';
import { useEffect, useId } from 'react';
import type { MovieCollectionResponse } from '@movie-explorer/contracts';

import { i18n } from '../../i18n';
import SearchResultCard, {
  hasMixedMovieAndSeries,
} from '../list/searchResultCard';
import { CardSkeletons } from '../skeleton';
import presentApiError from '../../util/errorPresentation';
import useRecommendationResource from './useRecommendationResource';
import type { RecommendationSource } from './useRecommendationResource';
import {
  CardCarouselControls,
  CardCarouselViewport,
  useCardCarousel,
} from '../cardCarousel';
import '../../pages/homePage/discover.scss';
import '../list/list.scss';
import './recommendationRow.scss';

interface Props {
  title: string;
  source: RecommendationSource;
  home?: boolean;
  allowMissingPosters?: boolean;
  excludedMovieIds?: number[];
  onCollectionLoaded?: (data: MovieCollectionResponse) => void;
  onHomeSourceChange?: (source: string | undefined) => void;
}

function RecommendationRowContent({
  title,
  source,
  home,
  allowMissingPosters,
  excludedMovieIds,
  onCollectionLoaded,
  onHomeSourceChange,
}: Props) {
  useTranslation();

  const headingId = useId();
  const { containerRef, data, error, pending, retry, delay } =
    useRecommendationResource(source);
  const cardsId = `${headingId}-cards`;

  const isCollection = source.kind === 'collection';
  const collection = data && 'collection' in data ? data.collection : undefined;
  const seen = new Set<string>();
  const results =
    data?.results.filter((item) => {
      const key = `${item.mediaType}:${item.id}`;

      if (
        (!isCollection && !allowMissingPosters && !item.posterUrl?.trim()) ||
        item.id === source.id ||
        (item.mediaType === 'movie' && excludedMovieIds?.includes(item.id)) ||
        seen.has(key) ||
        source.preferences?.excludedIds.includes(item.id)
      ) {
        return false;
      }
      seen.add(key);

      return true;
    }) ?? [];
  const showMediaType = hasMixedMovieAndSeries(results);
  const { viewportRef, overflowing, edges, measure, scroll } =
    useCardCarousel();

  useEffect(() => {
    if (data && 'collection' in data) {
      onCollectionLoaded?.(data);
    }
  }, [data, onCollectionLoaded]);

  useEffect(() => {
    onHomeSourceChange?.(data && 'source' in data ? data.source : undefined);
  }, [data, onHomeSourceChange]);

  const handleRetry = () => {
    if (pending || delay) {
      return;
    }

    containerRef.current?.focus({ preventScroll: true });
    retry();
  };
  const partial = data?.availability === 'partial';
  const feedback = error ? presentApiError(error)?.description : undefined;

  if (isCollection && data && !results.length) {
    return null;
  }

  const controls = overflowing && (
    <CardCarouselControls
      title={title}
      viewportId={cardsId}
      edges={edges}
      onScroll={scroll}
    />
  );

  return (
    <section
      ref={containerRef}
      className={`recommendation-row card-carousel discover-row ${home ? 'recommendation-row--home' : 'details-section'}`}
      aria-labelledby={headingId}
      aria-busy={pending}
      tabIndex={-1}
    >
      {home ? (
        <h3 id={headingId} className="visually-hidden">
          {title}
        </h3>
      ) : (
        <div className="details-section__heading">
          <h2 id={headingId}>{title}</h2>
          {controls}
        </div>
      )}
      <div aria-live="polite" className="list__summary">
        {isCollection && collection?.name && (
          <p className="discover-row__message">{collection.name}</p>
        )}
        <div className={home ? 'card-carousel__status' : undefined}>
          <p className="list__loaded visually-hidden" role="status">
            {pending && !data
              ? i18n.t('messages.loadingTitleEllipsis', {
                  title: title.toLowerCase(),
                })
              : i18n.t('messages.loadedCount', {
                  count: results.length,
                  kind: i18n.t('nouns.titles', { count: results.length }),
                }) + (pending ? i18n.t('messages.retrying') : '')}
          </p>
          {home && controls}
        </div>
        {partial && (
          <p className="discover-row__message">
            {isCollection
              ? i18n.t('ui.some_collection_movies_are_unavailable')
              : i18n.t('ui.some_recommendations_are_unavailable')}
          </p>
        )}
        {feedback && (
          <p className="discover-row__message" role="status">
            {feedback}
          </p>
        )}
        {!isCollection && !pending && data && !results.length && (
          <p className="discover-row__message" role="status">
            {data.results.length
              ? i18n.t(
                  'ui.no_recommendations_with_posters_are_available_right_now'
                )
              : i18n.t('ui.no_recommendations_are_available_right_now')}
          </p>
        )}
        {(error || partial) && (
          <button
            type="button"
            className="btn btn--outline btn--action"
            aria-disabled={pending || delay > 0}
            onClick={handleRetry}
          >
            {delay > 0
              ? i18n.t('messages.retryDelay', { count: delay })
              : i18n.t('ui.try_again')}
          </button>
        )}
      </div>
      {(results.length > 0 || (pending && !data)) && (
        <CardCarouselViewport
          id={cardsId}
          label={i18n.t('messages.scrollCards', { title })}
          viewportRef={viewportRef}
          onScroll={measure}
        >
          {pending && !data ? (
            <CardSkeletons count={5} />
          ) : (
            results.map((item) => (
              <div
                key={`${item.mediaType}:${item.id}`}
                className="discover-row__card"
              >
                <SearchResultCard
                  item={item}
                  headingLevel={home ? 4 : 3}
                  showMediaType={showMediaType}
                />
              </div>
            ))
          )}
        </CardCarouselViewport>
      )}
    </section>
  );
}

export default function RecommendationRow(props: Props) {
  useTranslation();

  const { source } = props;
  const key = source.category
    ? `${source.category}:${source.libraryKey ?? ''}`
    : `${source.resource}:${source.id}:${source.kind}`;

  return <RecommendationRowContent key={key} {...props} />;
}
