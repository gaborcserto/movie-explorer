export interface RangeBounds {
  min: number;
  max: number;
  step: number;
}

export type RangeEdge = 'from' | 'to';

// An empty bound means unrestricted. The outer slider positions are unrestricted
// too, so the full scale never excludes results on its own.
export function isUnrestrictedEdge(
  edge: RangeEdge,
  value: number,
  bounds: RangeBounds
) {
  return edge === 'from' ? value <= bounds.min : value >= bounds.max;
}

export function clampToBounds(value: number, bounds: RangeBounds) {
  return Math.min(bounds.max, Math.max(bounds.min, value));
}

// Slider position for a bound: typed values outside the scale sit at the end.
export function sliderPosition(
  text: string,
  edge: RangeEdge,
  bounds: RangeBounds
) {
  const value = Number(text);

  if (text === '' || !Number.isFinite(value)) {
    return edge === 'from' ? bounds.min : bounds.max;
  }

  return clampToBounds(value, bounds);
}

// ArrowUp/ArrowDown from a text input: one step, reaching the outer end clears the bound.
export function stepBound(
  text: string,
  direction: 1 | -1,
  bounds: RangeBounds,
  edge: RangeEdge
) {
  const current = sliderPosition(text, edge, bounds);
  const next = clampToBounds(current + direction * bounds.step, bounds);

  return isUnrestrictedEdge(edge, next, bounds) ? '' : String(next);
}
