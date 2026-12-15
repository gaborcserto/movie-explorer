import { RUNTIME_MAXIMUM, RUNTIME_MINIMUM, validYear } from '../filterState';

// Draft inputs stay as typed; these helpers decide when a boundary is unusable.

export const isRatingValue = (value: string) => {
  const rating = Number(value);

  return (
    Number.isFinite(rating) &&
    rating >= 0.5 &&
    rating <= 10 &&
    rating * 2 === Math.round(rating * 2)
  );
};

export const isRuntimeValue = (value: string) => {
  const minutes = Number(value);

  return (
    /^\d+$/.test(value) &&
    minutes >= RUNTIME_MINIMUM &&
    minutes <= RUNTIME_MAXIMUM
  );
};

// An empty boundary is unrestricted, so only a typed, unusable value is invalid.
export const isInvalidValue = (
  value: string,
  isValue: (value: string) => boolean
) => Boolean(value && !isValue(value));

export const isYearInvalid = (value: string) =>
  isInvalidValue(value, validYear);

export function isRangeReversed(
  from: string,
  to: string,
  isValue: (value: string) => boolean
) {
  return (
    Boolean(from && to) &&
    isValue(from) &&
    isValue(to) &&
    Number(from) > Number(to)
  );
}
