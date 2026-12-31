import type { SearchResponse } from '@movie-explorer/contracts';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import {
  getDiscoverySection,
  getStreamingProviderSection,
} from '../../util/apiUtils';
import { fetchFeedPage } from './discoverFeed';

vi.mock('../../util/apiUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/apiUtils')>()),
  getDiscoverySection: vi.fn(),
  getStreamingProviderSection: vi.fn(),
}));

const response: SearchResponse = {
  results: [],
  page: 1,
  totalPages: 1,
  totalResults: 0,
};

describe('fetchFeedPage request sharing', () => {
  it('shares one request among sections that show the same endpoint', async () => {
    vi.mocked(getDiscoverySection).mockResolvedValue(response);

    const featured = fetchFeedPage(
      { section: 'trending' },
      1,
      new AbortController().signal
    );
    const movies = fetchFeedPage(
      { section: 'trending', mediaType: 'movie' },
      1,
      new AbortController().signal
    );

    await expect(Promise.all([featured, movies])).resolves.toEqual([
      response,
      response,
    ]);
    expect(getDiscoverySection).toHaveBeenCalledTimes(1);
  });

  it('retries a failed page instead of reusing the failure', async () => {
    vi.mocked(getDiscoverySection)
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValue(response);

    await expect(
      fetchFeedPage({ section: 'new-movies' }, 1, new AbortController().signal)
    ).rejects.toThrow('temporary failure');
    await expect(
      fetchFeedPage({ section: 'new-movies' }, 1, new AbortController().signal)
    ).resolves.toEqual(response);
    expect(getDiscoverySection).toHaveBeenCalledTimes(2);
  });

  it('keeps a page request for a consumer that stays after another one leaves', async () => {
    let requestSignal: AbortSignal | undefined;
    vi.mocked(getDiscoverySection).mockImplementation(
      (_section, signal) =>
        new Promise<SearchResponse>((resolve) => {
          requestSignal = signal;
          setTimeout(() => resolve(response), 0);
        })
    );
    const leaving = new AbortController();

    const abandoned = fetchFeedPage(
      { section: 'popular-series' },
      1,
      leaving.signal
    );
    const kept = fetchFeedPage(
      { section: 'popular-series' },
      1,
      new AbortController().signal
    );
    leaving.abort();

    await expect(abandoned).rejects.toMatchObject({ name: 'AbortError' });
    await expect(kept).resolves.toEqual(response);
    expect(requestSignal?.aborted).toBe(false);
    expect(getDiscoverySection).toHaveBeenCalledTimes(1);
  });

  it('keeps feed pages separate per language and region, and per streaming provider', async () => {
    vi.mocked(getDiscoverySection).mockResolvedValue(response);
    vi.mocked(getStreamingProviderSection).mockResolvedValue(response);

    const signal = () => new AbortController().signal;
    const english = {
      language: 'en-US',
      region: 'US',
      newsEnabled: true,
    } as const;
    const hungarian = {
      language: 'hu-HU',
      region: 'HU',
      newsEnabled: true,
    } as const;

    usePreferencesStore.setState({ preferences: english });
    await fetchFeedPage({ section: 'trending' }, 1, signal());
    usePreferencesStore.setState({ preferences: hungarian });
    await fetchFeedPage({ section: 'trending' }, 1, signal());
    expect(getDiscoverySection).toHaveBeenCalledTimes(2);

    await fetchFeedPage(
      { section: null, provider: { id: 8, region: 'HU' } },
      1,
      signal()
    );
    await fetchFeedPage(
      { section: null, provider: { id: 337, region: 'HU' } },
      1,
      signal()
    );
    expect(getStreamingProviderSection).toHaveBeenCalledTimes(2);

    await fetchFeedPage({ section: 'trending', mediaType: 'tv' }, 1, signal());
    expect(getDiscoverySection).toHaveBeenCalledTimes(2);
  });
});
