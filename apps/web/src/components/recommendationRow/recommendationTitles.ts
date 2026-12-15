import type {
  PersonalizedRecommendationRequest,
  RecommendationTitle,
} from '@movie-explorer/contracts';

import type { RecommendationSource } from './useRecommendationResource';

const mediaTypeByResource = { movies: 'movie', series: 'tv' } as const;

// Movies and Series have separate numeric ID spaces, so every identity keeps its mediaType.
function titleKey(mediaType: 'movie' | 'tv', id: number) {
  return `${mediaType}:${id}`;
}

function excludedKeys(
  preferences: PersonalizedRecommendationRequest | undefined
) {
  if (!preferences) {
    return new Set<string>();
  }

  return new Set(
    preferences.excludedIds.map((id) => titleKey(preferences.mediaType, id))
  );
}

// Keeps the API's ranking order. Exclusions apply before duplicates are dropped,
// so a title hidden by the source never reappears later in the same list.
export default function visibleRecommendationTitles(
  titles: RecommendationTitle[],
  source: RecommendationSource,
  allowMissingPosters: boolean
): RecommendationTitle[] {
  const isCollection = source.kind === 'collection';
  const sourceKey = source.resource
    ? titleKey(mediaTypeByResource[source.resource], source.id)
    : undefined;
  const excluded = excludedKeys(source.preferences);
  const seen = new Set<string>();

  return titles.filter((item) => {
    const key = titleKey(item.mediaType, item.id);

    if (
      (!isCollection && !allowMissingPosters && !item.posterUrl?.trim()) ||
      key === sourceKey ||
      excluded.has(key) ||
      seen.has(key)
    ) {
      return false;
    }
    seen.add(key);

    return true;
  });
}
