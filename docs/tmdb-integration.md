# TMDB and OMDb integration

The API is the only component that calls TMDB. Provider code lives in
`apps/api/src/integrations/tmdb` and `apps/api/src/integrations/omdb`. Read the
[tmdb-integration skill](../.agents/skills/tmdb-integration/SKILL.md) before changing
provider requests, mapping, configuration, or failure handling.

## Configuration

TMDB settings are read by `tmdb.config.ts`; the variables are listed in
[development](development.md#environment-variables). The token is sent only in the
`Authorization: Bearer` header. It never appears in URLs or responses.

OMDb is optional. When `OMDB_API_KEY` is unset, rating requests return
`unavailable` with reason `not-configured` and no outbound call is made.

## Request behavior

| Aspect          | Behavior                                                                                                                                                                                                         |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timeout         | `TMDB_REQUEST_TIMEOUT_MS` (default 8000) applies to each TMDB request. Some operations use shorter budgets: related-title ranking metadata 1.5 s, favorite seed lookups (Similar and Recommendations lists) 6 s, collection enrichment 3 s total. |
| Retries         | None. The transport does not retry failed requests.                                                                                                                                                              |
| Concurrency     | Concurrent callers for the same cache key share one in-flight request.                                                                                                                                           |
| Failure caching | Failed and partial results are not cached. Recommendation pools cache only fully available results.                                                                                                              |
| Localization    | Each request runs in its own localization context. Cache keys include the language and region.                                                                                                                   |
| Mapping         | Responses are validated at the boundary, then mapped to contracts. Image paths are built from `TMDB_IMAGE_BASE_URL`. Watch-provider links are used only when they use `https`.                                   |

### Failure mapping

| Upstream condition                               | API response                                              |
| ------------------------------------------------ | --------------------------------------------------------- |
| `404` where the operation allows a missing title | Empty or not-found result, as documented by the endpoint  |
| `429`                                            | `429` with `Retry-After` when the upstream value is valid |
| Other non-success status                         | `502` `Movie provider request failed`                     |
| Timeout or aborted request                       | `504` `Movie provider request timed out`                  |
| Body that fails validation                       | `502` `Movie provider response was invalid`               |
| Connection error                                 | `502` `Movie provider request failed`                     |

Failures are logged with the operation name and status, without credentials.

## In-memory caches

Caches live in the API process. They are not shared across instances, and they reset
when the process restarts.

| Cache                                              | Key                                      | TTL                                       | Capacity                              | Notes                                         |
| -------------------------------------------------- | ---------------------------------------- | ----------------------------------------- | ------------------------------------- | --------------------------------------------- |
| Popular and top-rated pools (`TmdbRecommendationPools`) | Category, language, region          | 30 min; stale for 30 min on upstream failure | 4 pools                        | Only fully available pools are stored; shared in-flight loads |
| Discovery feeds, search pages, and streaming pools | Section or query, page, language, region | 5 min                                     | 100 entries                           | Shared in-flight loads                        |
| Streaming provider list                            | Region                                   | 5 min                                     | 32 entries                            |                                               |
| Title detail metadata (`TmdbRelatedTitles`)       | Title, language, region                  | 12 h                                      | 500 entries                           | Includes keywords; keyword-less responses are not stored |
| Similar and Recommendations lists                  | Title, list kind, language, region       | 6 h                                       | 200 entries                           | Shared by title pages and homepage seeds; available lists only |
| Cross-media keyword discover                       | Target type, keyword query, language, region | 6 h                                   | 200 entries                           | First page; available pages only              |
| Movie collections                                  | Collection ID                            | 30 min                                    | 100 collections                       | Collection membership references: 500 entries |
| Genre lists                                        | Language                                 | 60 min; stale for 60 min on upstream failure | 4 languages                        | Shared in-flight loads; failures not stored   |
| OMDb ratings                                       | Title                                    | 1 h when available; 60 s when unavailable | 500 entries                           |                                               |

## Mapping and contracts

- Each provider maps TMDB objects into application models in `*.mapper.ts` files,
  then into types from `@movie-explorer/contracts`.
- Raw TMDB types stay in integration files such as `tmdb.types.ts` and
  `tmdb-series.types.ts`.
- Recommendation and ranking signals are internal to the API. They never appear in a
  public response.

## Test coverage

Provider behavior is tested with mocked transports in `*.spec.ts` files next to each
provider, mapper, and cache. The API e2e suite uses a mocked provider. No test calls
TMDB or OMDb; see [testing](testing.md).
