// Router state for links from a movie or TV page to a person. The person page then
// starts at the top; other person links keep their current entry behavior.
export const scrollToTopState = { scrollToTop: true } as const;

export function startsAtTop(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'scrollToTop' in state &&
    state.scrollToTop === true
  );
}
