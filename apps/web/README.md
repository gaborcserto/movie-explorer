# Movie Explorer Web

React 19, TypeScript, and Vite frontend for Movie Explorer.

## Routes

- `/` (Discover homepage)
- `/search` and `/search/:searchQuery` (browse and search)
- `/movie/:movieId` (movie details)
- `/series/:id`, `/series/:id/seasons/:seasonNumber`, and `/series/:id/seasons/:seasonNumber/episodes/:episodeNumber` (series, season, and episode details)
- `/person/:id` (person details and filmography)
- `/library` (Favorites by default), `/library?collection=favorites`, and `/library?collection=watched`

Favorites, Watched, and Watchlist are independent guest-only collections for movies
and series, persisted in localStorage. Schema v1 Watchlist entries migrate into
Favorites. See [Library and preferences](../../docs/library.md). Movie details also show
**Similar Movies** with collection members first, followed by Recommendations
and Similar titles; see [Collections](../../docs/recommendations.md#movie-collections).

## Development

Install dependencies from the repository root with `npm ci`. Run the full app with `npm run dev`, or start only the frontend:

```sh
npm run dev --workspace @movie-explorer/web
```

Vite serves the frontend at `http://localhost:5173` and proxies `/api` requests to the local API on port `49100` by default. Set `PORT` for a different local API port or `VITE_API_BASE_URL` in `apps/web/.env` to target another API directly. See [.env.example](.env.example).

Set `VITE_SITE_URL` before a production build to enable public canonical URLs and
the homepage sitemap. Leave it empty for noindex preview builds. Optional
`VITE_SOCIAL_IMAGE_URL` supplies a public sharing image. Route metadata is updated
from loaded application data; reliable entity social cards require initial HTML
rendering at the selected host. See the [deployment baseline](../../docs/deployment.md).

## Structure

```text
src/
  components/   Search, filters, lists, details, and shared UI
  pages/        Search, person, and series pages
  util/         API client and data utilities
```

## Checks

Tests use Vitest and React Testing Library. Run checks from the repository root:

```sh
npm test --workspace @movie-explorer/web
npm run lint --workspace @movie-explorer/web
npm run build --workspace @movie-explorer/web
```

See the [root README](../../README.md) for setup and root-level commands, and the [API README](../api/README.md) for backend configuration and resources.
