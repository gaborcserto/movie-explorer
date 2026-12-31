# Movie Explorer API

NestJS 11 API for movies, series, people, and search. TMDB provides catalog data; OMDb can provide optional IMDb ratings.

## Development

Install dependencies from the repository root with `npm ci`. Copy the environment example and set the required `TMDB_ACCESS_TOKEN`:

```sh
cp apps/api/.env.example apps/api/.env
npm run start:dev --workspace @movie-explorer/api
```

In local development, the API listens on port `49100` by default so the port remains outside the common Windows excluded ranges. `PORT` and `HOST` can override the listener. Swagger UI is available at `http://localhost:49100/api-docs` in development. Production retains the `4000` default. Swagger UI and `/api-docs-json` are disabled by default when `NODE_ENV=production`; `SWAGGER_ENABLED=true` explicitly enables them.

`CORS_ORIGINS` accepts comma-separated exact frontend origins without trailing
slashes. Development defaults allow local frontend origins; production defaults
grant no cross-origin access. `GET /health` returns `{"status":"ok"}` without
probing upstream providers. See the [deployment baseline](../../docs/deployment.md)
for production startup, health monitoring, proxy routing and rate limiting.

## Configuration

The example file lists the optional TMDB base URL, image URL, language, region, and request timeout settings. `TMDB_REQUEST_TIMEOUT_MS` defaults to `8000` and accepts values from `1` to `60000` milliseconds. `OMDB_API_KEY` enables optional IMDb ratings; `OMDB_API_URL` defaults to `https://www.omdbapi.com/`.

## API resources

All routes use the `/api/v1` prefix:

- Movies: `/movies`
- Movie collections: `/movies/:id/collection` (normalized collection metadata and other movies, independent of detail/recommendation failures; see [Collections](../../docs/recommendations.md#movie-collections))
- Series, seasons, and episodes: `/series`
- Similar and recommended titles: `/movies/:id/similar`, `/movies/:id/recommendations`,
  `/series/:id/similar`, `/series/:id/recommendations` (see [availability and errors](../../docs/recommendations.md))
- Persons and filmographies: `/persons`
- Unified search and suggestions: `/search`
- Curated discovery feeds: `/discover/:section`
- Favorites-based recommendations: `POST /recommendations/personalized` with bounded typed seed/exclusion IDs (see [privacy, ranking and limits](../../docs/recommendations.md)).
- Random title recommendations: `/recommendations/:category` (see [retrieval, cache and failure semantics](../../docs/recommendations.md))
- IMDb-only ratings: `/ratings`

Swagger documents individual endpoints, parameters, and response schemas. Legacy `/movies` and `/api/v1/tv` route trees are not supported.

## Checks

Run these from the repository root:

```sh
npm test --workspace @movie-explorer/api
npm run test:e2e --workspace @movie-explorer/api
npm run lint --workspace @movie-explorer/api
npm run build --workspace @movie-explorer/api
```

The e2e suite uses a mocked provider and does not call TMDB. Keep `.env` files and credentials out of version control.
