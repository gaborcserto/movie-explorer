import type {
  CombinedFilmography,
  FilmographyMediaType,
  PersonDetails,
  PersonListResponse,
} from '@movie-explorer/contracts';

import combinedFilmography from './filmographyValidation';
import {
  record,
  availability,
  movieSection,
  filmography,
} from './partialValidation';
import { peopleList, personCore } from './movieValidation';
import { apiBaseUrl, requestValid } from './apiTransport';

// Person profiles, people listing, and filmography resources.
export const getPerson = async (
  id: number,
  signal?: AbortSignal,
  includeCombined = false
): Promise<PersonDetails> => {
  const body = await requestValid(
    `${apiBaseUrl}/api/v1/persons/${id}${includeCombined ? '?include=combinedFilmography' : ''}`,
    (value): value is PersonDetails =>
      personCore(value, id) &&
      (value.filmographyAvailability === undefined ||
        availability(value.filmographyAvailability)),
    { signal }
  );

  // Optional gallery metadata must never prevent the profile from rendering.
  if (
    body.profilePhotos !== undefined &&
    !movieSection({ photos: body.profilePhotos }, 'photos')
  ) {
    body.profilePhotos = undefined;
  } else {
    body.profilePhotos = body.profilePhotos?.filter(
      (photo) => photo.fullUrl.trim() && photo.thumbnailUrl.trim()
    );
  }

  if (
    body.combinedFilmography !== undefined &&
    !combinedFilmography(body.combinedFilmography)
  ) {
    body.combinedFilmography = {
      entries: [],
      groups: {
        movie: { status: 'unavailable' },
        tv: { status: 'unavailable' },
      },
    };
  }

  return body;
};

export const getFilmography = async (
  id: number,
  signal: AbortSignal
): Promise<Pick<PersonDetails, 'filmography'>> => {
  return requestValid(
    `${apiBaseUrl}/api/v1/persons/${id}/filmography`,
    (body): body is Pick<PersonDetails, 'filmography'> =>
      record(body) && filmography(body.filmography),
    { signal }
  );
};

export const getPeople = async (
  query: string,
  page = 1,
  signal?: AbortSignal
): Promise<PersonListResponse> => {
  const params = new URLSearchParams();

  if (query) {
    params.set('query', query);
  }
  params.set('page', String(page));

  return requestValid(`${apiBaseUrl}/api/v1/persons?${params}`, peopleList, {
    signal,
  });
};

export async function getCombinedFilmography(
  id: number,
  mediaType: FilmographyMediaType,
  signal: AbortSignal
): Promise<CombinedFilmography> {
  return requestValid(
    `${apiBaseUrl}/api/v1/persons/${id}/combined-filmography?mediaType=${mediaType}`,
    (body): body is CombinedFilmography => combinedFilmography(body, mediaType),
    { signal }
  );
}
