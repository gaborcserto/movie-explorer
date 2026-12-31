import { useTranslation } from 'react-i18next';
import type { SearchResult } from '@movie-explorer/contracts';

import Card from '../../card';
import type { CardHeadingLevel } from '../../card';
import { mediaPath } from '../../../util/seriesRoutes';
import { mediaTypeLabel } from './mediaTypeLabels';

export default function SearchResultCard({
  item,
  showMediaType = false,
  headingLevel,
}: {
  item: SearchResult;
  showMediaType?: boolean;
  headingLevel?: CardHeadingLevel;
}) {
  useTranslation();

  const person = item.mediaType === 'person';
  const label = mediaTypeLabel(item.mediaType);
  let date: string | undefined;
  let rating: number | undefined;

  if (item.mediaType !== 'person') {
    date =
      item.mediaType === 'tv'
        ? (item.firstAirDate ?? undefined)
        : item.releaseDate;
    if (
      item.rating !== undefined &&
      Number.isFinite(item.rating) &&
      item.rating > 0 &&
      item.rating <= 10
    ) {
      rating = item.rating;
    }
  }

  let subtitle: string | undefined;

  if (person) {
    subtitle = [label, item.knownForDepartment].filter(Boolean).join(' / ');
  } else if (showMediaType) {
    subtitle = label;
  }

  return (
    <Card
      key={`${item.mediaType}:${item.id}`}
      headingLevel={headingLevel}
      movie={{
        id: item.id,
        title: person ? item.name : item.title,
        posterUrl: person ? (item.profileUrl ?? '') : (item.posterUrl ?? ''),
        posterSrcSet: person ? item.profileSrcSet : item.posterSrcSet,
      }}
      destination={mediaPath(item.mediaType, item.id)}
      displayDate={date}
      subtitle={subtitle}
      rating={rating}
      libraryMedia={
        item.mediaType === 'person'
          ? undefined
          : {
              mediaType: item.mediaType,
              firstAirDate:
                item.mediaType === 'tv' ? item.firstAirDate : undefined,
            }
      }
    />
  );
}
