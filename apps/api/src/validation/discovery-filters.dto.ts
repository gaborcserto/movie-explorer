import { BadRequestException } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { WatchMonetizationType } from '@movie-explorer/contracts';

export const WATCH_MONETIZATION_TYPES = [
  'flatrate',
  'free',
  'ads',
  'rent',
  'buy',
] as const satisfies readonly WatchMonetizationType[];

export const MAX_PROVIDER_FILTERS = 20;

const FIRST_RELEASE_YEAR = 1870;
const LAST_RELEASE_YEAR = 9999;

// Accepts one comma-separated value or repeated keys; malformed tokens stay
// strings so the integer validator rejects them.
function toIntegerList(value: unknown): unknown {
  const tokens =
    typeof value === 'string'
      ? value.split(',').map((token) => token.trim())
      : value;

  if (!Array.isArray(tokens)) {
    return tokens;
  }

  return tokens.map((token: unknown) =>
    typeof token === 'string' && /^\d+$/.test(token) ? Number(token) : token,
  );
}

function toStringList(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.split(',').map((token) => token.trim());
  }

  return value;
}

/** Discovery filters shared by movie and series browse requests. */
export class DiscoveryFilterQuery {
  @ApiPropertyOptional({
    description:
      'Earliest release year (first air year for series); unrestricted when omitted',
    minimum: FIRST_RELEASE_YEAR,
    maximum: LAST_RELEASE_YEAR,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FIRST_RELEASE_YEAR)
  @Max(LAST_RELEASE_YEAR)
  releaseYearFrom?: number;

  @ApiPropertyOptional({
    description:
      'Latest release year (first air year for series); unrestricted when omitted',
    minimum: FIRST_RELEASE_YEAR,
    maximum: LAST_RELEASE_YEAR,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FIRST_RELEASE_YEAR)
  @Max(LAST_RELEASE_YEAR)
  releaseYearTo?: number;

  @ApiPropertyOptional({
    description: 'Maximum TMDB user rating',
    minimum: 0,
    maximum: 10,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  maximumRating?: number;

  @ApiPropertyOptional({
    description:
      'Streaming provider IDs in watchRegion; any selected provider matches',
    type: [Number],
    maxItems: MAX_PROVIDER_FILTERS,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toIntegerList(value))
  @IsArray()
  @ArrayMaxSize(MAX_PROVIDER_FILTERS)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  providers?: number[];

  @ApiPropertyOptional({
    description:
      'ISO 3166-1 region for provider and monetization filters, e.g. HU',
    minLength: 2,
    maxLength: 2,
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  watchRegion?: string;

  @ApiPropertyOptional({
    enum: WATCH_MONETIZATION_TYPES,
    isArray: true,
    description: 'Availability types in watchRegion; any selected type matches',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toStringList(value))
  @IsArray()
  @ArrayUnique()
  @IsIn(WATCH_MONETIZATION_TYPES, { each: true })
  monetization?: WatchMonetizationType[];
}

export const RUNTIME_MINIMUM_MINUTES = 1;
export const RUNTIME_MAXIMUM_MINUTES = 1000;

/**
 * Runtime bounds in minutes. Movie browse matches movie runtime; series browse
 * matches episode runtime, which TMDB compares against each show's episode lengths.
 */
export class RuntimeRangeQuery {
  @ApiPropertyOptional({
    description:
      'Minimum runtime in minutes (movies: runtime; series: episode runtime)',
    minimum: RUNTIME_MINIMUM_MINUTES,
    maximum: RUNTIME_MAXIMUM_MINUTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(RUNTIME_MINIMUM_MINUTES)
  @Max(RUNTIME_MAXIMUM_MINUTES)
  runtimeMin?: number;

  @ApiPropertyOptional({
    description:
      'Maximum runtime in minutes (movies: runtime; series: episode runtime)',
    minimum: RUNTIME_MINIMUM_MINUTES,
    maximum: RUNTIME_MAXIMUM_MINUTES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(RUNTIME_MINIMUM_MINUTES)
  @Max(RUNTIME_MAXIMUM_MINUTES)
  runtimeMax?: number;
}

interface DiscoveryFilterInput {
  search?: string;
  releaseYearFrom?: number;
  releaseYearTo?: number;
  minimumRating?: number;
  maximumRating?: number;
  runtimeMin?: number;
  runtimeMax?: number;
  providers?: number[];
  monetization?: WatchMonetizationType[];
  watchRegion?: string;
}

function hasRange(from?: number, to?: number): boolean {
  return from !== undefined && to !== undefined && from > to;
}

/** Rejects ranges and combinations the TMDB discover endpoints cannot express. */
export function assertDiscoveryFilters(query: DiscoveryFilterInput): void {
  if (hasRange(query.releaseYearFrom, query.releaseYearTo)) {
    throw new BadRequestException(
      'releaseYearFrom must not be after releaseYearTo',
    );
  }

  if (hasRange(query.minimumRating, query.maximumRating)) {
    throw new BadRequestException(
      'minimumRating must not exceed maximumRating',
    );
  }

  if (hasRange(query.runtimeMin, query.runtimeMax)) {
    throw new BadRequestException('runtimeMin must not exceed runtimeMax');
  }

  const usesWatchFilters = Boolean(
    query.providers?.length || query.monetization?.length,
  );

  if (usesWatchFilters && !query.watchRegion) {
    throw new BadRequestException(
      'watchRegion is required with provider or availability filters',
    );
  }

  const usesAdvancedFilters =
    query.releaseYearFrom !== undefined ||
    query.releaseYearTo !== undefined ||
    query.maximumRating !== undefined ||
    query.runtimeMin !== undefined ||
    query.runtimeMax !== undefined ||
    usesWatchFilters;

  // TMDB search endpoints accept no discover filters; these are not applied locally.
  if (query.search && usesAdvancedFilters) {
    throw new BadRequestException(
      'Advanced filters are not supported with text search',
    );
  }
}
