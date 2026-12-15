import { BadGatewayException } from '@nestjs/common';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';

// Pure mapping of TMDB watch-provider catalogs: validation, regional priority, and logo URLs.
export function validateProviderCatalog(value: unknown): void {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Array.isArray((value as Record<string, unknown>).results)
  ) {
    throw new BadGatewayException('Streaming provider response was invalid');
  }
}

export type CatalogProvider = StreamingProviderInfo & { priority: number };

export function providerCatalogResults(
  value: unknown,
  imageBaseUrl: string,
  region: string,
): CatalogProvider[] {
  const results = (value as { results: unknown[] }).results;

  return results.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return [];
    }

    const provider = entry as Record<string, unknown>;

    if (
      !Number.isSafeInteger(provider.provider_id) ||
      typeof provider.provider_id !== 'number' ||
      provider.provider_id < 1 ||
      typeof provider.provider_name !== 'string' ||
      !provider.provider_name.trim()
    ) {
      return [];
    }

    const logoUrl =
      typeof provider.logo_path === 'string' &&
      provider.logo_path.startsWith('/')
        ? `${imageBaseUrl.replace(/\/t\/p\/[^/]+\/?$/, '/t/p/w92')}${provider.logo_path}`
        : undefined;
    const priorities = provider.display_priorities;
    const regionalPriority =
      priorities && typeof priorities === 'object' && !Array.isArray(priorities)
        ? (priorities as Record<string, unknown>)[region]
        : undefined;
    const priority =
      typeof regionalPriority === 'number' &&
      Number.isFinite(regionalPriority) &&
      regionalPriority >= 0
        ? regionalPriority
        : typeof provider.display_priority === 'number' &&
            Number.isFinite(provider.display_priority) &&
            provider.display_priority >= 0
          ? provider.display_priority
          : Number.MAX_SAFE_INTEGER;

    return [
      {
        id: provider.provider_id,
        name: provider.provider_name.trim(),
        priority,
        ...(logoUrl && { logoUrl }),
      },
    ];
  });
}
