import type { StreamingProviderInfo } from '@movie-explorer/contracts';

export interface FeaturedStreamingProvider extends StreamingProviderInfo {
  label: string;
}

export const FEATURED_STREAMING_PROVIDER_COUNT = 6;

// Reference order and display labels for the services the homepage has always
// led with. Each reference lists normalized catalog names; regions without a
// match simply contribute fewer entries and the remainder is filled below.
const referenceProviders = [
  { label: 'Netflix', names: ['netflix'] },
  { label: 'SkyShowtime', names: ['skyshowtime'] },
  { label: 'Disney+', names: ['disneyplus', 'disney'] },
  { label: 'Max / HBO Max', names: ['max', 'hbomax'] },
  { label: 'Amazon Prime Video', names: ['amazonprimevideo', 'primevideo'] },
  { label: 'Apple TV+', names: ['appletvplus', 'appletv'] },
] as const;

// Rental and purchase stores, aggregators, and channel add-ons. These are
// deprioritized when filling the list, never hidden from the full catalog.
const secondaryVariant =
  /\b(store|channel|justwatch|beta|free|google play|youtube)\b/i;

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// The catalog arrives in TMDB regional display-priority order. That order is not
// a measure of subscriber popularity; it only decides which entries fill gaps.
export function selectFeaturedStreamingProviders(
  catalog: readonly StreamingProviderInfo[]
): FeaturedStreamingProvider[] {
  const featured: FeaturedStreamingProvider[] = [];
  const usedIds = new Set<number>();

  for (const { label, names } of referenceProviders) {
    const provider = catalog.find(
      (candidate) =>
        !usedIds.has(candidate.id) &&
        names.some((name) => name === normalizeName(candidate.name))
    );

    if (provider) {
      featured.push({ ...provider, label });
      usedIds.add(provider.id);
    }
  }

  // Secondary variants never pad the list; a sparse region simply shows fewer.
  for (const provider of catalog) {
    if (featured.length >= FEATURED_STREAMING_PROVIDER_COUNT) {
      break;
    }

    if (!usedIds.has(provider.id) && !secondaryVariant.test(provider.name)) {
      featured.push({ ...provider, label: provider.name });
      usedIds.add(provider.id);
    }
  }

  return featured;
}

// Featured services first in their reference order, then the rest of the
// regional catalog in its priority order.
export function orderStreamingProviders(
  catalog: readonly StreamingProviderInfo[]
): FeaturedStreamingProvider[] {
  const featured = selectFeaturedStreamingProviders(catalog);
  const featuredIds = new Set(featured.map((provider) => provider.id));

  return [
    ...featured,
    ...catalog
      .filter((provider) => !featuredIds.has(provider.id))
      .map((provider) => ({ ...provider, label: provider.name })),
  ];
}

// A region without saved choices falls back to the featured defaults. An empty
// saved list is an intentional choice and stays empty.
export function resolveSelectedServiceIds(
  saved: number[] | undefined,
  catalog: readonly StreamingProviderInfo[]
): number[] {
  return saved ?? selectFeaturedStreamingProviders(catalog).map(({ id }) => id);
}
