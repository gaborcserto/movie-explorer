/** Narrows an untrusted TMDB value to a plain object, rejecting arrays. */
export function tmdbRecord(
  value: unknown,
): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Body validator for endpoints whose shape is checked after the request. */
export function requireTmdbRecord(value: unknown): void {
  if (!tmdbRecord(value)) {
    throw new Error('Expected a TMDB object response');
  }
}
