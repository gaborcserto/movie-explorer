import type { StreamingProviderInfo } from '@movie-explorer/contracts';

import { selectFeaturedStreamingProviders } from './featuredStreamingProviders';

const provider = (id: number, name: string): StreamingProviderInfo => ({
  id,
  name,
});

test('keeps the homepage reference services first, in their established order', () => {
  const catalog = [
    provider(1, 'Apple TV Store'),
    provider(2, 'Apple TV+'),
    provider(3, 'Disney Plus'),
    provider(4, 'Netflix'),
    provider(5, 'SkyShowtime'),
    provider(6, 'HBO Max'),
    provider(7, 'Amazon Prime Video'),
  ];

  expect(
    selectFeaturedStreamingProviders(catalog).map(({ id, label }) => [
      id,
      label,
    ])
  ).toEqual([
    [4, 'Netflix'],
    [5, 'SkyShowtime'],
    [3, 'Disney+'],
    [6, 'Max / HBO Max'],
    [7, 'Amazon Prime Video'],
    [2, 'Apple TV+'],
  ]);
});

test('fills to six with priority-ordered regional services and skips store and channel variants', () => {
  const catalog = [
    provider(1, 'Netflix'),
    provider(2, 'Amazon Video'),
    provider(3, 'Apple TV Store'),
    provider(4, 'Hulu'),
    provider(5, 'HBO Max Amazon Channel'),
    provider(6, 'Peacock'),
    provider(7, 'Paramount Plus'),
    provider(8, 'The Roku Channel'),
    provider(9, 'Crunchyroll'),
  ];

  expect(
    selectFeaturedStreamingProviders(catalog).map(({ name, label }) => [
      name,
      label,
    ])
  ).toEqual([
    ['Netflix', 'Netflix'],
    ['Amazon Video', 'Amazon Video'],
    ['Hulu', 'Hulu'],
    ['Peacock', 'Peacock'],
    ['Paramount Plus', 'Paramount Plus'],
    ['Crunchyroll', 'Crunchyroll'],
  ]);
});

test('does not pad the featured list with store or channel variants', () => {
  const catalog = [
    provider(1, 'Apple TV Store'),
    provider(2, 'JustWatch TV Store'),
  ];

  expect(selectFeaturedStreamingProviders(catalog)).toEqual([]);
});

test('returns an empty featured list for an empty regional catalog', () => {
  expect(selectFeaturedStreamingProviders([])).toEqual([]);
});
