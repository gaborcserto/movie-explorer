# Recommendations

The app has two recommendation systems. This document describes their current behavior
and serves as the baseline for future recommendation work. Neither system uses an AI
model or stores user data on the server.

| System                   | Where it appears                                                                       | Endpoints                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1. Home recommendations  | Homepage **Recommendations** section, Movies and Series tabs                           | `GET /recommendations/:category`, `POST /recommendations/personalized`                                      |
| 2. Title recommendations | Movie and series detail pages: **Similar**, **Recommendations**, and movie collections | `GET /movies/:id/similar`, `/recommendations`, `/collection`; `GET /series/:id/similar`, `/recommendations` |

## 1. Home recommendations

### Purpose

Show a set of titles on the homepage. When the guest has Favorites or Watched titles,
the set is personalized from them. Favorites of either media type shape both tabs.
Otherwise it is a sample from popular titles.

### Inputs

- Favorites and Watched IDs for the selected media type, read from the browser Library
  ([library](library.md)).
- Favorite IDs of the other media type. They seed the selected tab only through
  cross-media keyword discovery (see below).
- The selected media type (`movie` or `tv`).
- The language and region preferences, sent as `language` and `watchRegion`.

Watchlist entries are not used. Watched entries of the other media type do not affect
the selected tab.

### Source selection (web app)

| Library state for the tab                                                       | Request                                                   |
| ------------------------------------------------------------------------------- | --------------------------------------------------------- |
| No Favorites or Watched titles for the tab, and no Favorites of the other type  | `GET /recommendations/popular-movies` or `popular-series` |
| Any Favorites or Watched titles for the tab, or any Favorites of the other type | `POST /recommendations/personalized`                      |

The personalized request sends:

- `favoriteIds`: up to three Favorite IDs of the selected type, spread across the sorted
  list. A library with one Favorite uses that title; with two or three, all are used.
- `crossMediaFavoriteIds`: up to two Favorite IDs of the other type, spread the same way.
  Omitted when there are none.
- `excludedIds`: all Favorite and Watched IDs for the selected type, capped at 1000. The
  first 1000 IDs in the sorted order are sent.

A library with Watched titles but no Favorites sends an empty `favoriteIds` list. When
the tab has no Favorites and no cross-media Favorites, the server uses only the popular
fallback, and the response reports `source: "popular"`.

### Personalized candidate selection (API)

1. **Same-media seeds (up to three).** For each seed, the API requests the TMDB Similar
   and Recommendations lists, first page only (`/{mediaType}/{id}/similar` and
   `/{mediaType}/{id}/recommendations`, 6-second budget each). Each list contributes up
   to 20 results. A title in both lists keeps its best list position. The seed's detail
   (`/{mediaType}/{id}?append_to_response=keywords`, 1.5-second budget) supplies its
   ranking metadata, genres, keywords, and collection.
2. **Cross-media seeds (up to two).** For each seed of the other type, the API reads the
   seed's detail (keywords, genres, collection) and takes its first three keyword IDs. One
   TMDB discover request on the selected type then returns the first page of titles with
   any of those keywords, sorted by popularity and requiring at least 20 votes
   (`/discover/{mediaType}?with_keywords=…`). The seed's genres are rewritten into the
   selected type's genre IDs (`tmdb-genre-equivalence.ts`): for example, Movie Action and
   Adventure both map to the Series Action & Adventure genre, and Series Sci-Fi & Fantasy
   maps to the two Movie genres. Genres with no counterpart in the target list are dropped.
   A seed without keywords contributes no candidates.
3. Candidates must match the requested media type, have a positive integer ID, a title,
   and a poster. They must not be a seed, Favorite, or Watched title. A cross-media seed
   never excludes a title of the requested type that shares its numeric ID.
4. Each unique candidate is scored against each seed that returned it. Scoring is
   described below. Cross-media seed scores are multiplied by 0.85 before they are
   combined.
5. The 10 strongest preliminary candidates are enriched with their own detail
   (`/{mediaType}/{id}?append_to_response=keywords`). Enrichment supplies keywords and
   collection, which the thematic and franchise signals need. It is bounded to ten
   requests per cold personalized request and is cached like all title detail.
6. Enrichment failure is not an error. A candidate that cannot be enriched keeps its list
   metadata and earns no thematic or collection credit.

### Seed scoring

The homepage model is in `seed-scoring.ts`. Title pages keep the scoring in
`title-ranking.ts`, which is unchanged. Each component is in `[0, 1]`, and missing
metadata earns **zero** credit. A candidate is never rewarded for information that is
unknown.

| Component         | Weight | Basis                                                                                                                  |
| ----------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| Thematic overlap  | 0.25   | Shared TMDB keywords with the seed, saturating after six shared keywords. Requires enrichment.                         |
| Relevance         | 0.20   | Best position in the seed's TMDB list (or discover page), `1 / (1 + rank / 10)`.                                       |
| Genre overlap     | 0.15   | Shared genres, weighted by rarity across the candidate set. A genre shared by most candidates is worth little.         |
| Collection        | 0.15   | 1 when the candidate and seed belong to the same TMDB collection (franchise), otherwise 0.                              |
| Quality           | 0.10   | Vote certainty (`votes / (votes + 100)`) times rating divided by 10. High ratings from few votes earn little.          |
| Proximity         | 0.05   | Rating closeness to the seed, weighted by the lower of the two vote certainties.                                       |
| Era               | 0.05   | Release year difference, `1 / (1 + gap / 20)`.                                                                         |
| Popularity        | 0.05   | 70% vote certainty; 30% a saturating popularity share.                                                                  |

Genre weights use `max(0.2, 1 - share of candidates with the genre)`. Genre overlap is
normalized by at least one unit, so a single common genre such as Drama is worth only its
small weight, not a full match.

Across seeds, the final score is the mean seed score plus 0.12 for each additional
supporting seed. The primary seed is the seed with the highest weighted score for that
title. Same-media seeds have weight 1; cross-media seeds have weight 0.85.

### Selection and diversity

`seed-selection.ts` chooses the ten returned titles in four steps.

- **Visible window.** The first five cards are picked greedily. Each candidate is
  discounted by 0.04 for every earlier pick in the window that represents the same
  interest: the same primary Favorite, or at least half of the same genres.
- **Quality floor.** A candidate can be promoted by the diversity adjustment only if its
  score is at least 85% of the best remaining candidate. Diversity reorders strong
  candidates; it does not promote weak ones.
- **Per-seed limit.** No more than four of the returned titles may share a primary
  Favorite. Further titles from that Favorite are deferred and fill only slots that would
  otherwise stay empty, so the result count is unchanged whenever enough candidates exist.
- **Stable order.** Ties are broken by best list position, then by ID. The same inputs
  always give the same order, and later pages of the list keep their order.

### Fallback

When fewer than 10 personalized results remain, the API fills the rest from the
popular pool for the media type (`popular-movies` or `popular-series`). Fallback titles
are filtered with the same rules and scored against the seed profiles with the same
model, including the cross-media weight, but without enrichment. When no seed produced
metadata, a neutral profile is used. Fallback never adds a duplicate.

If no personalized result is available and a failure occurred, the API returns that
failure. If the popular fallback also fails, the response is partial or errors.

### Response fields

- `source`: `favorites` (all results personalized, including results from cross-media
  seeds), `mixed` (personalized plus fallback), or `popular` (fallback only).
- `availability`: `partial` when a seed, metadata lookup, enrichment source, discover
  source, or fallback source failed or returned malformed data. Otherwise `available`.

The Swagger description also documents a `404` for the case where seeds fail and no
fallback is available. The service code returns the underlying failure instead, so a
`502`, `504`, or `429` is produced in that case. See the [roadmap](roadmap.md#known-issues).

### Duplicate prevention

- Duplicates are removed within each seed and across seeds, by title ID.
- Favorite, Watched, and same-media seed IDs are excluded before ranking.
- Fallback titles are checked against the results already selected.

### Caching and request behavior

| Layer                                              | Behavior                                                                                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Personalized response                              | Not cached. `Cache-Control: private, no-store`. No retries.                                                                                    |
| Similar and Recommendations lists                  | Cached for 6 hours per title, list kind, language, and region. Shared with title pages. Only available lists are stored.                      |
| Title detail (seed, enrichment, and title pages)   | Cached for 12 hours per title, language, and region. Includes keywords and collection, which title-page detail requests now append too. Failed or keyword-less lookups are not cached. |
| Cross-media keyword discover                       | Cached for 6 hours per target type, keyword query, language, and region. Only available pages are stored.                                       |
| Popular and top-rated pools                        | Cached for 30 minutes per category, language, and region. Up to five source pages (100 unique candidates) per pool. Partial pools are not stored. |
| Random sample response                             | `Cache-Control: no-store`. Ten titles are sampled from the cached pool on every request.                                                        |

Concurrent callers for the same list, detail, or discover key share one in-flight
request (`tmdb-ttl-cache.ts`). Failed loads are never stored, so the next request retries.

Upstream request cost on live TMDB, measured in a fresh process. The current columns were
measured before the seed-list cache and cross-media seeds were added, so they overstate
cold and warm cost for the current build. Previous cold counts are derived from that
build's request structure.

| Request                         | Previous (cold / warm) | Measured before this change (cold / warm) |
| ------------------------------- | ---------------------- | ----------------------------------------- |
| Movie, three Favorites          | 9 / 6                  | 19 / 6                                    |
| Movie, one Favorite             | 3 / 2                  | 13 / 2                                    |
| Series, two Favorites           | 6 / 4                  | 16 / 4                                    |

Fixture-verified with the deterministic mocked provider (not re-measured live): a warm
personalized request makes no upstream calls while its seed lists, details, and popular
pool are fresh, and a cold Movie request with three Favorites makes 3 x 2 seed-list
requests, 3 detail requests, and 5 popular pages before enrichment. Each cross-media seed
adds one detail request and one discover request when cold.

The web app limits cold pool loads to two at a time, so one slow row does not block the others.

### Library changes

Personal Library changes re-request only what the new inputs need. The frontend sends a
new personalized request for a tab only when that tab's inputs change: its Favorites,
its Favorites-plus-Watched exclusions, or the other type's Favorites. Watchlist changes
and Watched changes of the other type never change a tab's inputs.

| Change                                             | Ranking                                                         | Upstream requests (when cached data is fresh)            |
| -------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| Add a Favorite                                     | Recalculated from the new seed set                              | Only the new seed's lists and detail, plus new enrichment |
| Remove a Favorite                                  | Recalculated from the remaining seeds                           | None for the remaining seeds                             |
| Watched or Watchlist change (same type)            | Exclusions reapplied from cached candidates                     | None                                                     |
| Favorite of the other type added or removed        | Cross-media seeds recalculated                                  | Only the new cross-media seed's detail and discover     |
| Watched change of the other type                   | None; the tab's inputs do not change                            | None; no request is sent                                 |

Seed data is shared across users and tabs. Removing a Favorite does not evict other
seeds' data, and an unchanged Favorite is never requested again while its cache entry is
fresh. Each Library change still sends one personalized request for an affected tab; the
server recomputes from cache, and the row shows its loading state until the new result
arrives. Stale-while-revalidate is not implemented: an expired entry is requested again
before it is used.

### Configuration

All values are constants in `recommendations.service.ts`, `seed-scoring.ts`,
`seed-selection.ts`, and `tmdb-cross-media.ts`.

| Constant                            | Value | Rationale                                                                                 |
| ----------------------------------- | ----- | ----------------------------------------------------------------------------------------- |
| Same-media seeds                    | 3     | Bounds upstream fan-out and keeps seeds spread across the library.                        |
| Cross-media seeds                   | 2     | Bounds fan-out for the second source type; Favorites of the requested type come first.   |
| Cross-media weight                  | 0.85  | Benchmark: 0.6 and 1.0 both produced more weak top-ten results. Same-type Favorites rank above equal cross-type matches. |
| Enrichment limit                    | 20    | Detail lookups for the strongest preliminary candidates. Benchmark: 10 to 20 raised top-five 1.57 to 1.60 and top-ten 1.43 to 1.46 with no added weak results. |
| Seed support bonus                  | 0.12  | Per additional supporting seed.                                                           |
| Diversity penalty / window / floor  | 0.02 / 5 / 0.85 | Benchmark: penalty 0 gave the best top-five (1.62) but removed interest diversity; 0.04 cost top-five with no coverage gain. 0.02 keeps a small diversity effect. Floor 0.7 to 0.95 changed nothing measurable. |
| Per-seed limit                      | 4     | Unchanged.                                                                                |
| Cross-media keywords per query      | 3     | First three TMDB keyword IDs. Benchmark: a specificity policy (fewest titles first) at two keywords matched top-five and had fewer weak results, but the difference was within noise, so TMDB order is kept. |
| Cross-media minimum votes           | 20    | Filters obscure titles that share one keyword by accident.                                |

### Controlled evaluation

Four live Favorites sets were scored before and after the refinement that added
enrichment, using the same captured candidate lists. Each title was graded in advance with
this rubric:

- **2** — same franchise or collection, or the same core theme as a Favorite.
- **1** — related genre or audience.
- **0** — weakly related.

| Favorites set                         | Top-5 mean, previous → current | Top-10 mean, previous → current | Grade-0 titles in top 10, previous → current |
| ------------------------------------- | ------------------------------ | ------------------------------- | -------------------------------------------- |
| Marvel and family animation (3)       | 2.0 → 2.0                      | 1.8 → 1.8                       | 0 → 0                                        |
| Odyssey, Gollum, and Creed (3)        | 1.4 → 2.0                      | 1.4 → 1.3                       | 1 → 2                                        |
| Creed (1)                             | 1.4 → 1.6                      | 1.3 → 1.2                       | 3 → 3                                        |
| Two crime series                      | 1.8 → 2.0                      | 1.7 → 1.9                       | 0 → 0                                        |

Average top-5 grade improved from 1.65 to 1.9. Average top-10 grade is 1.55 in both
versions. The three-Favorite Creed mix gained a grade-0 title in the top 10 (a sports
drama with one shared keyword). Grades are a documented judgment on this small set, not
a measure of real-world recommendation quality. The evaluation covers four Favorites sets,
not a general sample. It was not repeated for the cross-media, list-cache, or
keyword-completeness changes; those changes have no measured quality result yet.

### Limitations

- Three same-media seeds and two cross-media seeds at most. Only the first page of each
  Similar, Recommendations, and keyword discover list is used.
- Cross-media candidates come only from keyword discovery. A seed without TMDB keywords
  contributes nothing. The keywords are the first three in TMDB's order, and shared
  keywords can match loosely, so cross-media results are less precise than same-media ones.
- Enrichment covers only the ten strongest preliminary candidates. Other candidates are
  ranked on list position and list metadata, without thematic or collection credit.
- The cross-media weight, the enrichment limit, and the seed support bonus are initial
  values. They have not been evaluated against a broader set of Favorites.
- Keyword and collection data come from TMDB. A title with no keywords earns no thematic
  credit, even when it is relevant.
- Exclusions are capped at 1000 IDs per request. Beyond that, older Favorites or Watched
  titles can reappear in personalized results.
- Watchlist entries neither seed nor exclude recommendations.
- The category endpoint is not personalized and does not take exclusions. Watched
  titles can appear in it.
- Stale-while-revalidate and background refresh are not implemented. Discovery feeds,
  collections, and genre lists still use their own cache implementations.

## 2. Title recommendations

### Purpose

Show related titles on a movie or series page: **Similar**, **Recommendations**, and
for movies that belong to a collection, the other members of that collection.

### Inputs

- The title ID and media type from the route.
- TMDB Similar and Recommendations lists for the title (`/{mediaType}/{id}/similar`
  and `/{mediaType}/{id}/recommendations`), cached like the homepage seed lists.
- Ranking metadata for the source title, from `/{mediaType}/{id}`.

### Candidate selection and ranking

- The API requests the TMDB list for the requested kind and ranks it against the
  source title's metadata with the title-page scoring in `title-ranking.ts`. That scoring is
  separate from the homepage model above and is unchanged by it.
- Up to 10 results are returned, in ranked order.
- Each candidate's score and signals are kept internally and are not part of the public
  card contract.

### Fallback and availability

- If the ranking metadata request fails, the list is still returned, marked `partial`.
- If the TMDB list request fails, the endpoint returns the classified upstream error.

### Movie collections

`GET /movies/:id/collection` returns the collection that a movie belongs to, with the
collection's other members.

| Step              | Behavior                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Reference lookup  | Reads the movie's TMDB details to find its collection. Movies outside a collection have no members to show.             |
| Collection lookup | Reads the collection's TMDB record.                                                                                     |
| Members           | The current movie is excluded. Members are ordered by release date, then by ID. Titles missing release dates sort last. |
| Budget            | Enrichment has a 3-second total budget.                                                                                 |
| Caching           | Membership references are cached for 30 minutes (500 entries). Collections are cached for 30 minutes (100 entries).     |

The web app shows collection members first in the **Similar Movies** row, followed by
TMDB Recommendations and Similar titles, with duplicates removed. Collections come only
from TMDB membership. The app does not maintain franchise data of its own.

### Limitations

- Collection membership is whatever TMDB reports. The app does not add cross-franchise
  groupings.
- Series do not have a collection endpoint.
- Related lists are first pages only.

## Measuring

Recommendation changes should be checked with the API unit tests for ranking
(`title-ranking.spec.ts`, `seed-scoring.spec.ts`, `seed-selection.spec.ts`,
`personalized-recommendations.spec.ts`, `cross-media-recommendations.spec.ts`,
`recommendations.service.spec.ts`), the TMDB pool, related-title, cross-media, cache, and
incremental-Favorites specs, and the recommendation e2e tests in
`apps/api/test/recommendations.e2e-spec.ts`. The web app's home recommendation tests cover
the request bodies for both same-media and cross-media Favorites. Measured latency against
live TMDB has not been recorded in this repository.

## Benchmark (deterministic, captured fixtures)

Fixtures in `apps/api/src/recommendations/benchmark/fixtures` are provider outputs captured
from live TMDB. Judgments in `benchmark/judgments` were written before the sweep, using
this rubric: **2** same franchise or the profile's core theme; **1** related genre or
audience; **0** weakly related. Only titles in each seed's top ten by TMDB list rank were
graded. Ungraded titles are reported separately and are not counted as zero. The
empty-library profile has no preference to judge and is covered by determinism checks only.
Grades were written by the author, not by independent raters, so they are a judgment on this
fixture set, not a general quality measurement.

Sweep over 15 graded profiles, one constant changed at a time (`ranking-benchmark.spec.ts`):

| Variant                      | Top-5 | Top-10 | Weak in top-10 | Seed coverage |
| ---------------------------- | ----- | ------ | -------------- | ------------- |
| Production (before decisions) | 1.570 | 1.428  | 1.07           | 0.97          |
| Same-media only              | 1.567 | 1.418  | 1.07           | 0.93          |
| Cross weight 0.6 / 1.0       | 1.567 / 1.589 | 1.419 / 1.404 | 1.13 / 1.20 | 0.97 |
| One cross seed               | 1.567 | 1.423  | 1.00           | 0.97          |
| No enrichment                | 1.383 | 1.404  | 1.20           | 0.97          |
| Enrichment limit 20          | 1.597 | 1.457  | 1.07           | 0.97          |
| Diversity penalty 0 / 0.02 / 0.08 | 1.616 / 1.597 / 1.537 | 1.428 / 1.428 / 1.428 | 1.07 | 0.97 |
| Keywords specific x2 / x3    | 1.570 / 1.553 | 1.427 / 1.419 | 1.00 / 1.07 | 0.97 |
| Support bonus 0              | 1.613 | 1.405  | 1.40           | 0.97          |

Decisions: enrichment limit 20 and diversity penalty 0.02 are adopted (the rest keep their
values, see the table above). Cross-media stays enabled: same-media-only gives the same
top-five and lower seed coverage, so cross-media is kept for coverage, not measured top-ten
gain. Its effect on this benchmark is small, and that is stated plainly.

Limitations: 15 profiles, one author's grades, first-page TMDB lists only, and vote filter
fixed at 20 during capture (vote-count and min-keyword-frequency sensitivity were not
measured). Upcoming titles with few votes can be excluded by the cross-media vote filter;
this was not quantified.

## Live measurements (verified, this change)

Measured against live TMDB from the compiled API, with a fetch counter for backend-to-TMDB
requests. Each frontend request is one application API call. Cold means no cached data.

| Scenario                                  | Latency (ms) | TMDB requests |
| ----------------------------------------- | ------------ | ------------- |
| Cold, one Favorite                        | 1107         | 23            |
| Warm, repeated identical                  | 1            | 0             |
| Cold, three Favorites                     | 1523         | 29            |
| Cold, cross-media (movie + Series)        | 673          | 18            |
| Cold, cross-only (two Series)             | 1895         | 16            |
| Add a Favorite to a warm profile          | 568          | 10            |
| Remove a Favorite from a warm profile     | 1            | 0             |
| Exclusion-only change                     | 1            | 0             |
| Equivalent order (reversed)               | 2            | 0             |
| Five concurrent identical cold requests   | ~2490 each   | ~21 total (shared) |
| Language change (hu-HU), same profile     | 1208         | 5             |
| Series tab, one Favorite, cold / warm     | 725 / 0      | 22 / 0        |

Expiry and outage (simulated by moving the clock and failing TMDB calls):
- 7 hours after warm-up, expired lists were refreshed (4 requests).
- 7 hours, TMDB outage: answered from cache with zero requests and no error.
- 20 hours, TMDB outage: beyond the stale window, the request fails with 502 rather than serving data indefinitely.

Streaming, Region HU, each provider cold then warm:

| Provider          | Titles | Movies / Series | Duplicates | Cold requests | Warm requests |
| ----------------- | ------ | --------------- | ---------- | ------------- | ------------- |
| Netflix           | 84     | 40 / 44         | 0          | 9             | 0             |
| SkyShowtime       | 88     | 40 / 48         | 0          | 9             | 0             |
| Disney+           | 79     | 39 / 40         | 0          | 9             | 0             |
| HBO Max (Max)     | 88     | 40 / 48         | 0          | 9             | 0             |
| Amazon Prime Video| 91     | 40 / 51         | 0          | 9             | 0             |
| Apple TV+         | 80     | 39 / 41         | 0          | 9             | 0             |

Each provider returns one page (page 2 is empty by design). Relevance was spot-checked only,
not graded. Popularity is TMDB's general popularity, not provider viewing data.
Intentionally empty service selections, Watched visibility, and My Services are
client-side behaviors and were not measured live.

## Browser verification (DRE-14)

Verified in the preview browser against the dev servers (API and web started from this
working tree):
- Desktop homepage: recommendation rows and tabs render with no error alert after a CORS
  fix (a CORS error was observed first, and the documented `CORS_ORIGINS` setting resolved it).
- Adding a Favorite from a card: the row shows "Based on your Favorites."
- Series tab after a Movie Favorite: shows cross-media Series recommendations.
- Phone (390 px) and tablet (820 px) layouts: no page-level horizontal overflow. Card rows
  scroll horizontally by design.
- Rapid toggling of three Favorites in sequence: stable final state, no alerts.

The remaining scenarios (loading, empty, and error states, Watched visibility, language and region, streaming Load more, and stale responses) were verified in the final closure section below.
Pixel-level desktop regression was not performed; see that section.

## Caching (current)

| Cache                          | TTL      | Stale fallback | Revalidate in background |
| ------------------------------ | -------- | -------------- | ------------------------ |
| Similar / Recommendations lists | 6 h     | 6 h            | No                       |
| Title detail metadata          | 12 h     | 12 h           | No                       |
| Keyword discover               | 6 h      | 6 h            | No                       |
| Discovery feeds and streaming pools | 5 min | 30 min    | Yes (max 2 in flight)    |
| Streaming provider catalog     | 5 min    | 60 min         | No                       |

Stale fallback applies only when a refresh fails, and never beyond the stale window. A
failed refresh does not overwrite a valid entry. Title detail is shared across languages
(its signals are language-neutral). Lists stay keyed by language and region because their
titles and posters are localized. Personalized rankings are not cached as responses: they
are recalculated from cached inputs, which costs 1 to 2 ms on a warm profile.

## Final closure decisions

- **Final personalized rankings are not cached as responses.** A warm personalized request
  recalculates from cached seed lists, details, and pools in about 1 ms with zero TMDB calls.
  A response cache would add a second invalidation path for Library state, so it is not used.
- **Collections are not moved to TtlCache.** Membership references are written through from
  title details, and collection lookups depend on them in a two-step flow. The cache has the
  same TTL, bound, and in-flight deduplication. Migrating it would mean rewriting intertwined
  logic for no behavioral gain, so it keeps its current implementation. Collection membership
  has a 30-minute TTL and 500 reference entries.
- **Upcoming titles share the released-title TTLs.** The data used for ranking (genres,
  keywords, collection, votes) changes slowly, and details refresh every 12 hours. Upcoming
  titles gain votes slowly, so the 20-vote minimum in keyword discover can exclude them. A
  date-based TTL would need release status in the cached signals, which they do not carry.
  This is a documented limitation, not a freshness defect.
- **Vote thresholds.** Live check on a Netflix (HU) streaming pool: titles released in the
  last 60 days appear at ranks 0 to 32, so the streaming vote half-point (500) does not hide new
  releases. Cross-media keyword discover for a generic keyword: the 20-vote minimum removes three
  of the top 20 by popularity, one of them recent. The threshold removes a few low-vote titles from
  the top of a generic keyword and does not suppress a class of titles. The streaming popularity
  divisor (4) was not varied separately. Values stay.
- **Cache lifetimes in use:** popular and top-rated pools 30 min (stale 30 min); genres 60 min
  (stale 60 min); similar and recommendation lists 6 h (stale 6 h); title detail 12 h (stale
  12 h); keyword discover 6 h (stale 6 h); discovery feeds and streaming pools 5 min (stale 30 min,
  revalidated in the background, at most two refreshes in flight); provider catalog 5 min (stale
  60 min).
- **Skipped API test.** The one skipped test is the sensitivity report writer in
  `ranking-benchmark.spec.ts`. It runs only when `BENCHMARK_REPORT` names an output file, so it
  is skipped by design during normal test runs and is not an environmental blocker.

## Closure verification

- Incremental equivalence (`recommendation-cache.spec.ts`): adding a Favorite, removing a
  Favorite, an exclusion-only change, a cross-media Favorite change, and an expired refresh each
  produce the same ranking as a fresh calculation over identical data. The exclusion-only change
  makes zero TMDB calls. The expiry case refetches after 13 hours.
- Live browser (preview browser against the working tree): streaming provider switching across
  Netflix, Disney+, and Max; Streaming Load more (five titles per click, no duplicates across
  pages); Recommendations Next scrolls the same ten titles horizontally, which is by design and
  not paging; Watched on a search result hides the title with Hide watched on and restores it
  when off; Hide watched does not apply to homepage rows, as documented; language switching and a
  rapid English-Magyar-English sequence end in English; region switching changes the provider
  list (Hungary includes SkyShowtime); a forced 503 shows "Streaming providers could not load"
  with a retry that recovers; a six-second delayed response shows skeleton placeholders with
  `aria-busy`; a delayed Netflix response that arrives after a Disney+ click does not replace
  the Disney+ row; a forced empty response shows "No titles are available right now."
- Layout: phone (390 px) and tablet (820 px) have no page-level horizontal overflow; desktop
  top-of-page capture matches the reference structure (header, search hero, tabs, featured card).
- Not verified in the browser: pixel-level desktop regression. The reference screenshot is a
  full-page Hungarian capture with a different region and live TMDB content, so pixel comparison
  is not meaningful. The comparison was qualitative only.
- Streaming payload: the backend returns the whole ranked pool (79 to 91 titles) in one response
  and the frontend renders five at a time. Rendering is paged; the payload is not.
