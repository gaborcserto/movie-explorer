import type {
  SeriesDetails,
  SeasonDetails,
  EpisodeDetails,
  EpisodeCredits,
} from '@movie-explorer/contracts';

export const credits: EpisodeCredits = {
  cast: [{ id: 11, name: 'Regular Actor', characters: ['Guide'] }],
  guestStars: [{ id: 12, name: 'Guest Actor', characters: ['Traveler'] }],
  crew: [
    {
      id: 13,
      name: 'Episode Writer',
      department: 'Writing',
      jobs: ['Writer', 'Story'],
    },
  ],
  sections: {
    cast: { status: 'available' },
    guestStars: { status: 'available' },
    crew: { status: 'available' },
  },
};
export const episode: EpisodeDetails = {
  id: 30,
  seriesId: 1,
  seasonNumber: 0,
  episodeNumber: 3,
  title: 'Arrival',
  description: 'A visitor arrives.',
  airDate: '2026-01-02',
  runtimeMinutes: 24,
  stillUrl: null,
  rating: 0,
  voteCount: 0,
  credits,
};
export const season: SeasonDetails = {
  id: 10,
  seriesId: 1,
  seasonNumber: 0,
  title: 'Special stories',
  description: null,
  posterUrl: null,
  airDate: null,
  episodeCount: 3,
  episodes: [
    { ...episode, id: 10, episodeNumber: 1, title: 'Beginning' },
    episode,
    { ...episode, id: 80, episodeNumber: 8, title: 'Departure' },
  ],
};
export const series: SeriesDetails = {
  mediaType: 'tv',
  id: 1,
  title: 'The Journey',
  originalTitle: 'Original Journey',
  firstAirDate: '2025-01-01',
  posterUrl: null,
  genres: ['Adventure'],
  description: null,
  originalLanguage: 'en',
  status: 'Returning Series',
  inProduction: true,
  lastAirDate: null,
  seasonCount: 2,
  episodeCount: 12,
  episodeRuntimeMinutes: [24],
  rating: 8.5,
  voteCount: 200,
  originCountries: ['US'],
  backdropUrl: null,
  creators: [{ id: 7, name: 'Creator' }],
  networks: [{ id: 9, name: 'Network', logoUrl: null, originCountry: 'US' }],
  productionCompanies: [],
  seasons: [
    { ...season },
    { ...season, id: 50, seasonNumber: 5, title: 'Book Five' },
  ],
};
