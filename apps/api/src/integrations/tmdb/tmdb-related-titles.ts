import { BadGatewayException, NotFoundException } from '@nestjs/common';
import type {
  RecommendationTitle,
  RelatedTitleKind,
} from '@movie-explorer/contracts';

import { localizationKey } from '../../localization';
import type {
  RankedRecommendationPool,
  SeedCandidatePool,
} from '../../recommendations/recommendation-provider';
import type { TitleSignals } from '../../recommendations/title-ranking';
import { rankTitles } from '../../recommendations/title-ranking';
import { rankingSignals } from './tmdb-ranking-signals';
import { mapSearch, searchPage } from './tmdb-search.mapper';
import { TmdbTransport } from './tmdb.transport';
import { TtlCache } from './tmdb-ttl-cache';

// TMDB Similar and Recommendations change slowly; detail metadata is stable per title.
const SEED_LIST_TTL_MS = 6 * 60 * 60 * 1000;
const SEED_LIST_CAPACITY = 200;
const DETAIL_TTL_MS = 12 * 60 * 60 * 1000;
const DETAIL_CAPACITY = 500;

interface MappedRelatedPage {
  results: RecommendationTitle[];
  signals: Map<number, TitleSignals>;
  malformed: boolean;
}

/**
 * Maps one TMDB list page. Adult titles are dropped on purpose; malformed entries are
 * skipped and reported. The page fails only when every valid entry is malformed.
 */
export function mapRelatedPage(
  body: unknown,
  mediaType: 'movie' | 'tv',
  imageBaseUrl: string,
  excludedId?: number,
): MappedRelatedPage {
  const page = searchPage(body);
  const results = new Map<number, RecommendationTitle>();
  const signals = new Map<number, TitleSignals>();
  let malformed = false;
  let validCount = 0;

  for (const entry of page.results) {
    // Adult exclusions are intentional filtering, not a degraded response.
    if (
      entry &&
      typeof entry === 'object' &&
      'adult' in entry &&
      entry.adult === true
    ) {
      continue;
    }

    const mapped = mapSearch(
      {
        page: page.page,
        total_pages: page.total_pages,
        total_results: page.total_results,
        results: [entry],
      },
      mediaType,
      imageBaseUrl,
    ).results[0];

    if (!mapped || mapped.mediaType === 'person') {
      malformed = true;
      continue;
    }

    validCount += 1;

    if (
      mapped.id !== excludedId &&
      !results.has(mapped.id) &&
      results.size < 20
    ) {
      results.set(mapped.id, mapped);
      signals.set(mapped.id, rankingSignals(entry, mediaType));
    }
  }

  if (malformed && validCount === 0) {
    throw new BadGatewayException('Movie provider response was invalid');
  }

  return { results: [...results.values()], signals, malformed };
}

export async function findRelatedTitles(
  transport: TmdbTransport,
  imageBaseUrl: string,
  mediaType: 'movie' | 'tv',
  id: number,
  kind: RelatedTitleKind,
  timeoutMs?: number,
): Promise<RankedRecommendationPool> {
  const body = await transport.request({
    path: `/${mediaType}/${id}/${kind}`,
    operation: `${mediaType}-${kind}`,
    query: { page: '1' },
    allowNotFound: true,
    timeoutMs,
    validateBody: (value) => {
      if (searchPage(value).page !== 1) {
        throw new Error('Unexpected related titles page');
      }
    },
  });

  if (body === undefined) {
    throw new NotFoundException('Title not found');
  }

  const page = mapRelatedPage(body, mediaType, imageBaseUrl, id);

  return {
    results: page.results,
    signals: page.signals,
    availability: page.malformed ? 'partial' : 'available',
  };
}

// Title signals hold IDs, votes, dates and ratings, which do not change with language or
// region. Sharing them keeps one detail per title across locales; lists stay localized.
const detailKey = (mediaType: 'movie' | 'tv', id: number) =>
  `${mediaType}:${id}`;

/** Homepage seed lists; both are first-page TMDB lists. */
const SEED_KINDS: readonly RelatedTitleKind[] = ['similar', 'recommendations'];

/** Locale- and region-scoped title lists and metadata, reused across requests and users. */
export class TmdbRelatedTitles {
  private readonly lists = new TtlCache<RankedRecommendationPool>({
    capacity: SEED_LIST_CAPACITY,
    ttlMs: SEED_LIST_TTL_MS,
    staleMs: SEED_LIST_TTL_MS,
  });
  private readonly details = new TtlCache<TitleSignals>({
    capacity: DETAIL_CAPACITY,
    ttlMs: DETAIL_TTL_MS,
    staleMs: DETAIL_TTL_MS,
  });

  constructor(
    private readonly transport: TmdbTransport,
    private readonly imageBaseUrl: string,
  ) {}

  /**
   * Stores signals from a title-page detail response. Those responses omit keywords, so
   * they are kept only when keywords are present; otherwise thematic scoring would lose
   * its input silently for the cache lifetime.
   */
  remember(mediaType: 'movie' | 'tv', id: number, body: unknown) {
    const signals = rankingSignals(body, mediaType);

    if (signals.keywordIds !== undefined) {
      this.details.set(detailKey(mediaType, id), signals);
    }
  }

  /**
   * Homepage seed pool: TMDB Similar and Recommendations, first page each, in best-list
   * order. Scoring happens in the recommendation service, not here. The seed fails only
   * when both lists fail; ranking metadata failure marks it partial. Partial lists are
   * not cached, so a malformed page is retried on the next request.
   */
  async findSeedPool(
    mediaType: 'movie' | 'tv',
    id: number,
    timeoutMs?: number,
  ): Promise<SeedCandidatePool> {
    const [lists, [source]] = await Promise.all([
      Promise.allSettled(
        SEED_KINDS.map((kind) =>
          this.relatedList(mediaType, id, kind, timeoutMs),
        ),
      ),
      Promise.allSettled([
        this.source(mediaType, id, Math.min(timeoutMs ?? 1500, 1500)),
      ]),
    ]);
    const loaded = lists.flatMap((list) =>
      list.status === 'fulfilled' ? [list.value] : [],
    );
    const failures = lists.filter(
      (list): list is PromiseRejectedResult => list.status === 'rejected',
    );

    if (!loaded.length) {
      throw failures[0].reason;
    }

    const titles = new Map<number, RecommendationTitle>();
    const ranks = new Map<number, number>();
    const signals = new Map<number, TitleSignals>();

    for (const pool of loaded) {
      pool.results.forEach((title, rank) => {
        const best = ranks.get(title.id);

        if (best === undefined || rank < best) {
          ranks.set(title.id, rank);
          titles.set(title.id, title);
        }
        const metadata = pool.signals?.get(title.id);

        if (metadata && !signals.has(title.id)) {
          signals.set(title.id, metadata);
        }
      });
    }

    const ordered = [...ranks]
      .sort(([idA, rankA], [idB, rankB]) => rankA - rankB || idA - idB)
      .flatMap(([id]) => titles.get(id) ?? []);
    const partial =
      failures.length > 0 ||
      source.status === 'rejected' ||
      loaded.some((pool) => pool.availability === 'partial');

    return {
      results: ordered,
      ranks,
      signals,
      sourceSignals: source.status === 'fulfilled' ? source.value : undefined,
      availability: partial ? 'partial' : 'available',
    };
  }

  /** Candidate detail metadata (keywords, collection) for bounded enrichment. */
  titleSignals(mediaType: 'movie' | 'tv', id: number): Promise<TitleSignals> {
    return this.source(mediaType, id, 1500);
  }

  async find(
    mediaType: 'movie' | 'tv',
    id: number,
    kind: RelatedTitleKind,
    timeoutMs?: number,
  ): Promise<RankedRecommendationPool> {
    const [related, source] = await Promise.allSettled([
      this.relatedList(mediaType, id, kind, timeoutMs),
      this.source(mediaType, id, Math.min(timeoutMs ?? 1500, 1500)),
    ]);

    if (related.status === 'rejected') {
      throw related.reason;
    }

    const sourceSignals =
      source.status === 'fulfilled' ? source.value : undefined;
    const pool = related.value;
    const ranked = rankTitles(
      sourceSignals ?? {},
      pool.results,
      pool.signals ?? new Map(),
    ).slice(0, 10);

    return {
      results: ranked.map(({ title }) => title),
      scores: new Map(ranked.map(({ title, score }) => [title.id, score])),
      signals: pool.signals,
      sourceSignals,
      availability:
        source.status === 'rejected' ? 'partial' : pool.availability,
    };
  }

  // Title pages and seed pools share one list per title, kind and locale.
  private relatedList(
    mediaType: 'movie' | 'tv',
    id: number,
    kind: RelatedTitleKind,
    timeoutMs?: number,
  ): Promise<RankedRecommendationPool> {
    return this.lists.load(
      localizationKey(`${mediaType}:${id}:${kind}`),
      () =>
        findRelatedTitles(
          this.transport,
          this.imageBaseUrl,
          mediaType,
          id,
          kind,
          timeoutMs,
        ),
      (pool) => pool.availability === 'available',
    );
  }

  // Keywords are requested with the detail, so only complete signals are cached.
  private source(
    mediaType: 'movie' | 'tv',
    id: number,
    timeoutMs: number,
  ): Promise<TitleSignals> {
    return this.details.load(
      detailKey(mediaType, id),
      () =>
        this.transport
          .request({
            path: `/${mediaType}/${id}`,
            operation: `${mediaType}-ranking-source`,
            query: { append_to_response: 'keywords' },
            timeoutMs,
            validateBody: (value) => {
              if (
                !value ||
                typeof value !== 'object' ||
                !('id' in value) ||
                value.id !== id ||
                !('genres' in value) ||
                !Array.isArray(value.genres)
              ) {
                throw new Error('Invalid ranking source');
              }
            },
          })
          .then((body) => rankingSignals(body, mediaType)),
      (signals) => signals.keywordIds !== undefined,
    );
  }
}
