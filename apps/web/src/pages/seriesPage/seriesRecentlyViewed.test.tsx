import { waitFor } from '@testing-library/react';

import useRecentlyViewedStore from '../../features/recentlyViewed/recentlyViewedStore';
import { series } from '../../testUtils/seriesFixtures';
import { installSeriesPageMocks, setup } from '../../testUtils/seriesPageSetup';

vi.mock('../../components/search/headerSearch', () => ({
  default: () => null,
}));

installSeriesPageMocks();

describe('Series page recently viewed entries', () => {
  beforeEach(() => {
    localStorage.clear();
    useRecentlyViewedStore.setState({ items: [] });
  });

  it('records a loaded series with only the fields its card renders', async () => {
    setup('/series/1');

    // The fixture has no poster, so the entry omits it instead of storing null.
    await waitFor(() =>
      expect(useRecentlyViewedStore.getState().items).toEqual([
        {
          mediaType: 'tv',
          id: series.id,
          title: series.title,
          firstAirDate: series.firstAirDate,
          rating: series.rating,
          language: 'en-US',
        },
      ])
    );
  });
});
