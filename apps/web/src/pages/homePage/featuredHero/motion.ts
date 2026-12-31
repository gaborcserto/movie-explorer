export const FEATURED_AUTOPLAY_INTERVAL_MS = 6000;
export const FEATURED_TRANSITION_DURATION_MS = 700;
export const FEATURED_TRANSITION_EASING = 'ease-in-out';

export function getFeaturedSlideIndex(
  physicalIndex: number,
  itemCount: number
) {
  if (itemCount <= 0) {
    return 0;
  }

  if (physicalIndex === 0) {
    return itemCount - 1;
  }

  if (physicalIndex === itemCount + 1) {
    return 0;
  }

  return physicalIndex - 1;
}
