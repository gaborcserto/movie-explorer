import { movieHistorySignature } from '../list/useSearchHistory';
import {
  countActiveFilters,
  manualProviderIds,
  normalizeFilters,
  normalizeSearchFilters,
  readFilters,
  readSearchView,
  writeFilters,
} from './filterState';

test.each(['all', 'tv', 'people'])(
  'restores %s and normalizes repeated/invalid filters without losing unrelated params',
  (view) => {
    const params = new URLSearchParams(
      `view=${view}&view=invalid&filter=drama&year=wrong&rating=8&extra=a&extra=b&sorting=title&order=asc`
    );
    const next = normalizeSearchFilters(params, true);

    expect(readSearchView(next)).toBe(view);
    expect(next.getAll('view')).toEqual([view]);
    expect(next.get('filter')).toBe('drama');
    expect(next.get('rating')).toBe('8');
    expect(next.has('year')).toBe(false);
    expect(next.has('sorting')).toBe(false);
    expect(next.has('order')).toBe(false);
    expect(next.getAll('extra')).toEqual(['a', 'b']);
    expect(normalizeSearchFilters(next, true).toString()).toBe(next.toString());
  }
);

test.each(['invalid', 'series', 'movies', ''])(
  'canonicalizes invalid/default view %s to legacy Movies',
  (view) => {
    const next = normalizeSearchFilters(
      new URLSearchParams(`view=${view}&year=2005`),
      true
    );

    expect(next.toString()).toBe('year=2005');
    expect(readSearchView(next)).toBe('movies');
  }
);

test('Series year changes preserve dormant Movie selections and unrelated repeated state', () => {
  const params = new URLSearchParams(
    'view=tv&filter=drama&rating=8&year=2005&extra=a&extra=b'
  );
  const next = writeFilters(
    params,
    { ...readFilters(params, true), yearFrom: '2010', yearTo: '2010' },
    true
  );

  expect(next.toString()).toBe(
    'view=tv&filter=drama&rating=8&year=2010&extra=a&extra=b'
  );
});

test('normalizes multi-genre selection in genre order without duplicates', () => {
  const filters = readFilters(
    new URLSearchParams('filter=drama%2Caction&filter=drama'),
    false
  );

  expect(filters.filter).toEqual(['action', 'drama']);
  expect(
    writeFilters(new URLSearchParams(), filters, false).get('filter')
  ).toBe('action,drama');
});

test.each([
  ['default sorting', 'popularity', 'desc', ''],
  ['explicit ascending order', 'title', 'asc', 'sorting=title&order=asc'],
  ['explicit descending order', 'title', 'desc', 'sorting=title&order=desc'],
])(
  'round trips %s through canonical URL parameters',
  (_, sorting, order, expected) => {
    const params = new URLSearchParams(
      expected || 'sorting=popularity&order=desc'
    );
    const filters = readFilters(params, false);

    expect(filters.sorting).toBe(sorting);
    expect(filters.order).toBe(order);
    expect(writeFilters(params, filters, false).toString()).toBe(expected);
  }
);

test('forces relevance sorting and omits sort parameters in search mode', () => {
  const params = new URLSearchParams('sorting=title&order=asc');
  const filters = readFilters(params, true);

  expect(filters.sorting).toBe('popularity');
  expect(filters.order).toBe('desc');
  expect(writeFilters(params, filters, true).toString()).toBe('');
});

test('normalizes invalid sorting and order to the default sort and order', () => {
  const filters = readFilters(
    new URLSearchParams('sorting=unknown&order=invalid'),
    false
  );

  expect(filters.sorting).toBe('popularity');
  expect(filters.order).toBe('desc');
});

test('movie history uses canonical repeated filters and ignores invalid URL values', () => {
  expect(
    movieHistorySignature(
      'query',
      new URLSearchParams('filter=Drama&filter=crime,drama&year=bad&rating=no')
    )
  ).toBe(
    movieHistorySignature('query', new URLSearchParams('filter=crime,drama'))
  );
  expect(
    movieHistorySignature(undefined, new URLSearchParams('filter=crime'))
  ).not.toBe(
    movieHistorySignature(undefined, new URLSearchParams('filter=drama'))
  );
});

test('normalizes invalid and repeated Series genres deterministically', () => {
  const params = new URLSearchParams(
    'view=tv&seriesGenre=drama,invalid,drama&seriesGenre=comedy&extra=a&extra=b'
  );
  const next = normalizeSearchFilters(params, false);

  expect(next.get('seriesGenre')).toBe('comedy,drama');
  expect(next.getAll('extra')).toEqual(['a', 'b']);
  expect(normalizeSearchFilters(next, false).toString()).toBe(next.toString());
  expect(
    normalizeSearchFilters(
      new URLSearchParams('view=tv&seriesGenre=invalid'),
      false
    ).has('seriesGenre')
  ).toBe(false);
});

test('reads legacy single-year URLs as one-year browse ranges', () => {
  const values = readFilters(new URLSearchParams('year=2005'), false);

  expect(values).toMatchObject({ yearFrom: '2005', yearTo: '2005' });
  expect(
    normalizeFilters(new URLSearchParams('year=2005'), false).toString()
  ).toBe('yearFrom=2005&yearTo=2005');
});

test('keeps text search on its single-year parameter and drops advanced filters', () => {
  const params = new URLSearchParams(
    'year=2005&yearFrom=1990&runtimeMin=90&ratingMax=8&providers=8&providerRegion=US&services=mine&availability=free'
  );

  expect(readFilters(params, true)).toMatchObject({
    yearFrom: '2005',
    yearTo: '2005',
    ratingMax: '',
    runtimeMin: '',
    runtimeMax: '',
    providers: [],
    providerRegion: '',
    myServices: false,
    availability: [],
  });
  expect(normalizeFilters(params, true).toString()).toBe('year=2005');
});

test('drops reversed or invalid ranges as a unit so the URL never carries a contradiction', () => {
  expect(
    readFilters(new URLSearchParams('yearFrom=2010&yearTo=2000'), false)
  ).toMatchObject({ yearFrom: '', yearTo: '' });
  expect(
    readFilters(new URLSearchParams('rating=8&ratingMax=6'), false)
  ).toMatchObject({ rating: '', ratingMax: '' });
  expect(
    readFilters(new URLSearchParams('runtimeMin=120&runtimeMax=60'), false)
  ).toMatchObject({ runtimeMin: '', runtimeMax: '' });
  expect(
    readFilters(new URLSearchParams('yearFrom=2010&yearTo=20x0'), false)
  ).toMatchObject({ yearFrom: '2010', yearTo: '' });
});

test('keeps only valid, unique provider IDs and canonical availability types', () => {
  const values = readFilters(
    new URLSearchParams(
      'providers=337,8,8,abc,0&providerRegion=HU&availability=ads,subscription,flatrate,free,free'
    ),
    false
  );

  expect(values.providers).toEqual([8, 337]);
  expect(values.availability).toEqual(['flatrate', 'free', 'ads']);
});

test('rejects malformed provider region codes and runtime bounds outside TMDB limits', () => {
  expect(
    readFilters(
      new URLSearchParams('providers=8&providerRegion=hungary'),
      false
    ).providerRegion
  ).toBe('');
  expect(
    readFilters(new URLSearchParams('runtimeMin=0&runtimeMax=1001'), false)
  ).toMatchObject({ runtimeMin: '', runtimeMax: '' });
});

test('My Services is a flag in the URL and never stores provider IDs', () => {
  const values = readFilters(
    new URLSearchParams('services=mine&providers=8&providerRegion=US'),
    false
  );
  const next = writeFilters(
    new URLSearchParams(),
    { ...values, providers: [], providerRegion: '' },
    false
  );

  expect(values.myServices).toBe(true);
  expect(next.toString()).toBe('services=mine');
});

test('series browse reads episode runtime bounds like movie runtime', () => {
  const values = readFilters(
    new URLSearchParams('view=tv&runtimeMin=30&runtimeMax=60'),
    false
  );

  expect(values).toMatchObject({ runtimeMin: '30', runtimeMax: '60' });
  expect(
    normalizeFilters(
      new URLSearchParams('view=tv&runtimeMin=30'),
      false
    ).toString()
  ).toBe('view=tv&runtimeMin=30');
});

test('series browse drops reversed episode runtime bounds', () => {
  const values = readFilters(
    new URLSearchParams('view=tv&runtimeMin=120&runtimeMax=60'),
    false
  );

  expect(values).toMatchObject({ runtimeMin: '', runtimeMax: '' });
});

test('writes ranges, providers and availability and omits default and empty values', () => {
  const params = new URLSearchParams('extra=keep');
  const next = writeFilters(
    params,
    {
      ...readFilters(new URLSearchParams(), false),
      yearFrom: '1990',
      yearTo: '2000',
      ratingMax: '8',
      runtimeMin: '90',
      runtimeMax: '120',
      providers: [8, 337],
      providerRegion: 'HU',
      availability: ['free', 'buy'],
      sorting: 'rating',
      order: 'desc',
    },
    false
  );

  expect(next.toString()).toBe(
    'extra=keep&yearFrom=1990&yearTo=2000&ratingMax=8&runtimeMin=90&runtimeMax=120&providers=8%2C337&providerRegion=HU&availability=free%2Cbuy&sorting=rating&order=desc'
  );
});

test('omits the provider region when no provider is selected', () => {
  const next = writeFilters(
    new URLSearchParams('providerRegion=HU'),
    {
      ...readFilters(new URLSearchParams(), false),
      providerRegion: 'HU',
      providers: [],
    },
    false
  );

  expect(next.toString()).toBe('');
});

test('manual provider picks apply only in the region they were chosen for', () => {
  const values = readFilters(
    new URLSearchParams('providers=8&providerRegion=HU'),
    false
  );

  expect(manualProviderIds(values, 'HU')).toEqual([8]);
  expect(manualProviderIds(values, 'US')).toEqual([]);
});

test('counts provider and availability selections in the trigger badge', () => {
  const manual = readFilters(
    new URLSearchParams(
      'providers=8,337&providerRegion=HU&availability=free&yearFrom=2000'
    ),
    false
  );
  const mine = readFilters(
    new URLSearchParams('services=mine&runtimeMin=90'),
    false
  );

  expect(countActiveFilters(manual, { series: false, isSearch: false })).toBe(
    4
  );
  expect(countActiveFilters(mine, { series: false, isSearch: false })).toBe(2);
});

test('normalization is idempotent for the full browse filter set', () => {
  const once = normalizeFilters(
    new URLSearchParams(
      'year=2005&rating=7.5&ratingMax=9&runtimeMin=60&providers=8,8&providerRegion=US&services=mine&availability=ads,free&sorting=title&order=asc'
    ),
    false
  );
  const twice = normalizeFilters(once, false);

  expect(twice.toString()).toBe(once.toString());
});
