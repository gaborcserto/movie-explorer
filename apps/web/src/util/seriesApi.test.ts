import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { credits, episode, season, series } from '../testUtils/seriesFixtures';
import {
  ApiRequestError,
  getEpisode,
  getEpisodeCredits,
  getSeason,
  getSeries,
} from './apiUtils';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('Series API client', () => {
  it('uses canonical API paths for each Series resource', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(series))
      .mockResolvedValueOnce(Response.json(season))
      .mockResolvedValueOnce(Response.json(episode))
      .mockResolvedValueOnce(Response.json(credits));
    await getSeries(1);
    await getSeason(1, 0);
    await getEpisode(1, 0, 3);
    await getEpisodeCredits(1, 0, 3);

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'http://localhost:4000/api/v1/series/1',
      'http://localhost:4000/api/v1/series/1/seasons/0',
      'http://localhost:4000/api/v1/series/1/seasons/0/episodes/3',
      'http://localhost:4000/api/v1/series/1/seasons/0/episodes/3/credits',
    ]);
  });

  it.each([
    { ...series, id: 2 },
    { ...series, voteCount: -1 },
    { ...series, originCountries: ['USA'] },
    { ...series, creators: [null] },
    { ...series, seasons: [{ ...season }, { ...season }] },
    { ...series, firstAirDate: '2026-02-30' },
  ])('rejects malformed series contracts %#', async (body) => {
    fetchMock.mockResolvedValue(Response.json(body));

    await expect(getSeries(1)).rejects.toEqual(
      new ApiRequestError('invalid-response')
    );
  });

  it.each([
    { ...season, episodes: null },
    { ...season, episodeCount: 10 },
    { ...season, seasonNumber: 1 },
    { ...season, episodes: [{ ...episode, seriesId: 2 }], episodeCount: 1 },
    { ...season, episodes: [episode, episode], episodeCount: 2 },
  ])('rejects malformed season contracts %#', async (body) => {
    fetchMock.mockResolvedValue(Response.json(body));

    await expect(getSeason(1, 0)).rejects.toMatchObject({
      category: 'invalid-response',
    });
  });

  it.each([
    { ...episode, episodeNumber: 4 },
    { ...episode, runtimeMinutes: 0 },
    { ...episode, credits: { ...credits, sections: {} } },
    {
      ...episode,
      credits: { ...credits, cast: [{ name: 'Bad', characters: null }] },
    },
  ])('rejects malformed episode contracts %#', async (body) => {
    fetchMock.mockResolvedValue(Response.json(body));

    await expect(getEpisode(1, 0, 3)).rejects.toMatchObject({
      category: 'invalid-response',
    });
  });
});
