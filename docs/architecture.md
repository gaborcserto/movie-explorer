# Architecture

Movie Explorer is an npm workspace monorepo. A React single-page app calls a NestJS
API; the API is the only component that talks to TMDB and the optional OMDb service.

## Repository layout

| Path                 | Package                     | Responsibility                                                             |
| -------------------- | --------------------------- | -------------------------------------------------------------------------- |
| `apps/web`           | `@movie-explorer/web`       | React 19 app: routes, UI, URL and local state, API client                  |
| `apps/api`           | `@movie-explorer/api`       | NestJS 11 API: HTTP validation, services, provider integrations            |
| `packages/contracts` | `@movie-explorer/contracts` | Public TypeScript contracts shared by both apps                            |
| `infrastructure/aws` | `@movie-explorer/aws`       | AWS CDK app, Lambda packaging, CloudFront edge functions                   |
| `scripts/`           | root                        | Changed-file check, agent validation, readability check                    |
| `.agents/`           | root                        | Agent skills and workflows (see [agent engineering](agent-engineering.md)) |
| `docs/`              | root                        | Maintained documentation                                                   |
| `.notes/`            | root, git-ignored           | Internal audits, evidence, and planning records                            |

## Boundaries

- The browser never calls TMDB or OMDb. The web app calls only the Movie Explorer
  API through `apps/web/src/util/apiTransport.ts` and the modules around it.
- Within the API, controllers validate HTTP input and delegate to services.
  Services depend on provider interfaces. Integrations under
  `apps/api/src/integrations/tmdb` and `apps/api/src/integrations/omdb` own provider
  configuration, HTTP calls, provider types, and mapping to application contracts.
- Provider response shapes do not leave the integration layer. Responses to the
  browser always use the shared contracts.
- `packages/contracts` holds only public shapes that both apps consume. Backend-only
  types, such as the ranking signals in `apps/api/src/recommendations`, stay in the API.

## Request flow

1. The web app builds the request URL from `VITE_API_BASE_URL`. An empty value uses
   same-origin `/api`; Vite proxies it to the API on port `49100` in development.
   Requests use a 12-second client timeout. Changing the language or region preference
   aborts requests still in flight.
2. `configureHttp` (`apps/api/src/configure-http.ts`) runs for every request:
   - Sets `X-Content-Type-Options: nosniff` and `X-Robots-Tag: noindex`, and removes
     `X-Powered-By`.
   - Applies CORS for the exact origins in `CORS_ORIGINS`.
   - Reads the `language` and `watchRegion` query parameters, rejects anything except
     `en-US`/`hu-HU` and a two-letter uppercase region, and stores them in an
     `AsyncLocalStorage` context. `watchRegion` defaults to `US`; `language` defaults to `en-US`.
   - Runs a global `ValidationPipe` with `transform: true`.
3. A controller validates its DTO and calls a service.
4. The service calls a provider (for example `TmdbMovieProvider` or
   `TmdbDiscoveryProvider`). The provider uses `TmdbTransport`, which adds the Bearer
   token, applies the timeout, and maps upstream failures to HTTP errors.
5. The mapper converts the TMDB response into a contract. `HttpErrorFilter` returns
   Nest exception bodies unchanged, and sets `Retry-After` for rate-limit errors.

## Web application

Routes are defined in `apps/web/src/App.tsx`. Detail pages for series and people load
lazily; the movie detail route renders inside the home page component.

| Route                                                                                                           | Content                                                         |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `/`, `/search`, `/search/:searchQuery`                                                                          | Discover home, browse lists, and search                         |
| `/movie/:movieId`                                                                                               | Movie details                                                   |
| `/series/:id`, `/series/:id/seasons/:seasonNumber`, `/series/:id/seasons/:seasonNumber/episodes/:episodeNumber` | Series, season, and episode details                             |
| `/person/:id`                                                                                                   | Person details and filmography                                  |
| `/library`                                                                                                      | Library tabs: `collection=watchlist`, `favorites`, or `watched` |
| `/news`                                                                                                         | Language-dependent Movie & Series News                          |
| `/tv/...`                                                                                                       | Legacy redirects to `/series/...`                               |
| `*`                                                                                                             | Error page                                                      |

### State ownership

| State                                                    | Owner                                                      | Shareable by URL |
| -------------------------------------------------------- | ---------------------------------------------------------- | ---------------- |
| Browse view, search text, applied filters, sorting, page | URL search parameters (`components/filter/filterState.ts`) | Yes              |
| Selected title, season, episode, person                  | Route parameters                                           | Yes              |
| Advanced Filters draft                                   | Local React state in the filter panel                      | No               |
| Library (Favorites, Watched, Watchlist)                  | Zustand store persisted to `localStorage`                  | No               |
| Language and streaming region                            | Preferences store persisted to `localStorage`              | No               |
| News visibility                                          | Preferences store persisted to `localStorage`              | No               |
| My Services and hide-watched setting                     | Browsing preferences store persisted to `localStorage`     | No               |

See [library](library.md) for storage keys and [filters and sorting](filters-and-sorting.md)
for URL parameters.

## API resource map

All routes use the `/api/v1` prefix except the health checks. Swagger documents each
endpoint when `SWAGGER_ENABLED` is on.

| Resource        | Endpoints                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Movies          | `GET /movies` (browse, search, filters, sort); `GET /movies/suggestions`; `GET /movies/:id`; `/movies/:id/watch-providers`, `/collection`, `/similar`, `/recommendations`, `/ratings`, `/credits`, `/videos`, `/photos`, `/posters`                              |
| Series          | `GET /series` (browse); `GET /series/:id`; `/series/:id/seasons/:seasonNumber`; `/seasons/:seasonNumber/episodes/:episodeNumber` and its `/credits`; `/series/:id/images`, `/videos`, `/watch-providers`, `/similar`, `/recommendations`, `/ratings`, `/credits` |
| Persons         | `GET /persons` (browse or search by name); `GET /persons/:id`; `/persons/:id/filmography`; `/persons/:id/combined-filmography`                                                                                                                                   |
| Search          | `GET /search` (movies, series, persons); `GET /search/suggestions`                                                                                                                                                                                               |
| Discover        | `GET /discover/:section`; `GET /discover/providers`; `GET /discover/streaming/:providerId`                                                                                                                                                                       |
| Recommendations | `GET /recommendations/:category`; `POST /recommendations/personalized`                                                                                                                                                                                           |
| News            | `GET /news?language=en-US&page=1&limit=20&imageOnly=false` (language also accepts `hu-HU`; `imageOnly` is optional)                                                                                                                                             |
| Ratings         | `GET /ratings/:mediaType/:id/imdb`                                                                                                                                                                                                                               |
| Health          | `GET /health` and `GET /api/health` (both return `{"status":"ok"}`; neither calls TMDB)                                                                                                                                                                          |

News is an application-owned NestJS feature. `apps/api/src/news/news-sources.ts`
contains seven English feeds from four publishers and four Hungarian feeds from
four publishers. The registry follows the existing `ContentLanguage` contract;
the API does not mix languages or fall back between them. Feed URLs and recent
entries were checked directly on 2026-12-30. Samples below were the recent entries
returned by the inspected feeds; image counts describe metadata recognized by the
parser in those samples, not image availability on publisher pages.

| Publisher | Language | Verified feed URL | HTTP / redirect check | Categories / recent sample | Images | Recent entries | Relevance and decision |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Variety | English | `https://variety.com/v/film/feed/` | 200 RSS; 0 redirects | Film, reviews, awards and box office; a broad fashion item was filtered | 10/10 | 10 | Retained, film-specific feed; image metadata present |
| Variety | English | `https://variety.com/v/tv/feed/` | 200 RSS; 0 redirects | TV and streaming; a parade and an NFL item were filtered | 10/10 | 10 | Retained, TV-specific feed; broad-category entries require filtering |
| Collider | English | `https://collider.com/feed/` | 200 XML | Movie News, TV News and TV | 10/10 | 10 | Retained; strict media classification removes unclassified entries |
| The Hollywood Reporter | English | `https://www.hollywoodreporter.com/movies/movie-news/feed/` | 200 RSS | Movie News and Movies | 0/10 | 10 | Added; relevant film-specific feed, but no recognized image metadata |
| The Hollywood Reporter | English | `https://www.hollywoodreporter.com/tv/tv-news/feed/` | 200 RSS | TV and TV News; sports/NFL entries are excluded | 0/10 | 10 | Added; relevant TV-specific feed, with category filtering |
| Deadline | English | `https://deadline.com/v/film/feed/` | 200 RSS | Film feed includes some unrelated categories | 12/12 | 12 | Added as film-specific feed; unrelated categories are rejected |
| Deadline | English | `https://deadline.com/v/tv/feed/` | 200 RSS | TV feed includes NFL, sports and football categories | 12/12 | 12 | Added as TV-specific feed; unrelated categories are rejected |
| Mafab | Hungarian | `https://www.mafab.hu/rss.php` | 200 XML | `KultĂşra`; recent Hungarian film/TV titles | 20/20 | 20 | Retained; links, dates, summaries and image metadata present |
| Filmtekercs | Hungarian | `https://www.filmtekercs.hu/feed/` | 200 RSS; 1 redirect | `Sorozat`, `Kritika`, `Magazin` | 0/20 | 20 | Retained; relevant film/series coverage, images often absent |
| Sorozatjunkie | Hungarian | `https://www.sorozatjunkie.hu/feed/` | 200 XML | Series coverage | 0/20 | 20 | Retained; relevant TV coverage, no recognized image metadata |
| IGN Hungary | Hungarian | `https://hu.ign.com/feed.xml` | 200 XML | Gaming and movie/TV tags | 40/40 | 40 | Added; strict classification excludes gaming-only entries |

Each sample included article titles, links, publication dates and summaries. The
sample counts describe currently available entries, not a measured publication
frequency. Duplicate URLs across feeds are merged by the API before pagination.

Candidate decisions: Puliwood's homepage points to a GSPlus-hosted mixed feed,
while checked Puliwood feed paths returned HTML 404; it was not treated as an
independent publisher feed. Checked Filmhu RSS paths redirected to an HTML 404.
Screen Rant returned XML but its sample included gaming content, so it was not
selected. A general Deadline feed was not used because live results included
unrelated sports; verified film and TV category feeds were used with category
exclusions. The Hollywood Reporter's verified category feeds were selected despite
missing recognized image metadata because their sampled content and specificity were
suitable. Explicit syndication and image reuse terms were not conclusively confirmed
for the selected sources. RSS availability alone is not a reuse license.

The API keeps a five-minute per-source fresh cache and retains successful data for
up to 30 minutes as stale fallback when a refresh fails. Concurrent requests share
one source refresh. Pagination is applied to the merged, newest-first article list;
equal and missing dates have deterministic ID ordering. A partial response returns
available and stale articles with `status: "partial"`; a total cold failure returns 502. `summary` and `imageUrl` are nullable. Feed images are linked directly from
source-approved HTTPS hosts and are not proxied or stored.

The parser strips markup from summaries, caps excerpts at 280 characters, removes
tracking parameters, validates HTTPS links and publisher image hosts, and rejects
entries tagged with unrelated categories. `mediaTypes` is a multi-value application
contract (`movie`, `tv`); articles with no reliable type remain available in the All
view, while feeds configured for strict classification omit unclassified items.
Duplicate canonical article URLs merge their media types and available summaries or
images. The homepage requests `imageOnly=true`, selecting image-bearing articles
before its 12-item limit. The News page requests one bounded collection of up to 500
articles, filters it locally by All, Movies or TV Shows, then reveals 12 items at a
time. Its deterministic article-ID layout assigns a subset of cards a two-column
span on wider screens; the grid uses one column on mobile. Cards without an image
omit the media frame entirely.

The
single global News setting lives in the existing preferences `localStorage` record and defaults to
enabled, including for older records. Disabling it hides the homepage section and
navigation item, prevents News requests, cancels the last unshared request, and
redirects a direct `/news` visit to Home. Disabling News while its page is open
also returns the visitor to Home immediately.

Discover sections are `trending`, `new-movies`, `new-series`, `popular-movies`,
`popular-series`, `cinema`, `coming-soon`, `streaming-movies`, and `streaming-series`.
Recommendation categories are `popular-movies`, `top-rated-movies`, `popular-series`,
and `top-rated-series`.

Legacy `/movies` and `/api/v1/tv` route trees are not served.

## Shared contracts

Contracts in `packages/contracts/src` are grouped by domain: `availability`,
`collections`, `discovery`, `localization`, `movies`, `persons`, `ratings`,
`recommendations`, `search`, `series`, and `watch-providers`. Both apps import from
the package index.

When a contract changes, update the API mapping, the web consumers, and the relevant
tests in the same change. The [API contract change](../.agents/skills/api-contract-change/SKILL.md)
skill describes the process.

## Error model

| Situation                                           | Response                                                       |
| --------------------------------------------------- | -------------------------------------------------------------- |
| Invalid query, body, or path                        | `400` from validation, with class-validator messages           |
| Unsupported `language` or `watchRegion`             | `400`, `Unsupported language or watchRegion`                   |
| Unknown or missing title                            | `404`                                                          |
| TMDB rate limit                                     | `429`, with `Retry-After` when the upstream value is parseable |
| TMDB request timeout                                | `504`, `Movie provider request timed out`                      |
| TMDB error, invalid response, or connection failure | `502` with a generic provider message                          |

Provider messages stay generic so client responses do not expose upstream details.
Operational detail goes to the server log.
