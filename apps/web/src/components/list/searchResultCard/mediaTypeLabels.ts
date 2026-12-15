import { i18n } from '../../../i18n';

const typeLabels = {
  get movie() {
    return i18n.t('ui.movie');
  },
  get tv() {
    return i18n.t('mediaTypes.tv');
  },
  get person() {
    return i18n.t('ui.person');
  },
};

export function mediaTypeLabel(mediaType: 'movie' | 'tv' | 'person'): string {
  return typeLabels[mediaType];
}

// Movie and Series labels help only where one collection mixes both types.
export function hasMixedMovieAndSeries(
  items: readonly { mediaType: string }[]
): boolean {
  return (
    items.some((item) => item.mediaType === 'movie') &&
    items.some((item) => item.mediaType === 'tv')
  );
}
