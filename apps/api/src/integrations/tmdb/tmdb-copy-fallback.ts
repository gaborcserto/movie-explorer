import { tmdbRecord } from './tmdb-record';

// Detail fallback is bounded to one English request, only for missing copy.
// Lists deliberately avoid per-result enrichment and its unbounded cost.
const localizedDetailPath =
  /^\/(movie|tv|person)\/\d+(?:\/season\/\d+(?:\/episode\/\d+)?)?$/;
const childCollections = ['episodes', 'seasons'] as const;

export function supportsEnglishCopyFallback(path: string): boolean {
  return localizedDetailPath.test(path);
}

export function copyFieldFor(path: string): string {
  return path.startsWith('/person/') ? 'biography' : 'overview';
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim());
}

function isMissingCopy(value: Record<string, unknown>, copyField: string) {
  const copy = value[copyField];

  return copy === null || (typeof copy === 'string' && !copy.trim());
}

export function hasMissingCopy(
  record: Record<string, unknown>,
  copyField: string,
): boolean {
  return (
    isMissingCopy(record, copyField) ||
    childCollections.some((field) => {
      const children = record[field];

      return (
        Array.isArray(children) &&
        children.some((value: unknown) => {
          const child = tmdbRecord(value);

          return child !== undefined && isMissingCopy(child, copyField);
        })
      );
    })
  );
}

function fillChildCopy(localized: unknown[], english: unknown[]) {
  for (const value of localized) {
    const child = tmdbRecord(value);

    if (!child || typeof child.id !== 'number') {
      continue;
    }

    const source = english
      .map(tmdbRecord)
      .find((candidate) => candidate?.id === child.id);

    if (!source) {
      continue;
    }

    for (const copy of ['overview', 'name']) {
      if (
        (child[copy] == null || child[copy] === '') &&
        hasText(source[copy])
      ) {
        child[copy] = source[copy];
      }
    }
  }
}

/** Fills blank localized copy in place from a matching English response. */
export function fillMissingCopy(
  record: Record<string, unknown>,
  fallback: Record<string, unknown>,
  copyField: string,
): void {
  for (const field of [copyField, 'title', 'name', 'tagline']) {
    if (!hasText(record[field]) && hasText(fallback[field])) {
      record[field] = fallback[field];
    }
  }

  for (const field of childCollections) {
    const localizedChildren = record[field];
    const englishChildren = fallback[field];

    if (Array.isArray(localizedChildren) && Array.isArray(englishChildren)) {
      fillChildCopy(localizedChildren, englishChildren);
    }
  }
}
