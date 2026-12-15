import type {
  MovieDetails,
  PersonDetails,
  SearchResult,
  SeriesDetails,
} from '@movie-explorer/contracts';

// Each entry keeps only the fields the search result card renders, using the card's own variant per type.
export function movieHistoryEntry(movie: MovieDetails): SearchResult {
  return {
    mediaType: 'movie',
    id: movie.id,
    title: movie.title,
    posterUrl: movie.posterUrl,
    releaseDate: movie.releaseDate,
    rating: movie.rating,
  };
}

export function seriesHistoryEntry(series: SeriesDetails): SearchResult {
  return {
    mediaType: 'tv',
    id: series.id,
    title: series.title,
    posterUrl: series.posterUrl ?? undefined,
    firstAirDate: series.firstAirDate ?? undefined,
    rating: series.rating ?? undefined,
  };
}

export function personHistoryEntry(person: PersonDetails): SearchResult {
  return {
    mediaType: 'person',
    id: person.id,
    name: person.name,
    profileUrl: person.profileUrl,
    knownForDepartment: person.knownForDepartment,
  };
}
