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

1. The web app builds the request URL from `VITE_API_BASE_URL`. In development this
   defaults to `http://localhost:4000`; in production an empty value means same-origin
   `/api`. Requests use a 12-second client timeout. Changing the language or region
   preference aborts requests still in flight.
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
| Ratings         | `GET /ratings/:mediaType/:id/imdb`                                                                                                                                                                                                                               |
| Health          | `GET /health` and `GET /api/health` (both return `{"status":"ok"}`; neither calls TMDB)                                                                                                                                                                          |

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
