# Movie Explorer

<img src="apps/web/public/movie-explorer-logo.svg" alt="Movie Explorer" width="110">

Movie Explorer is a full-stack application for discovering and exploring movies, TV series, and people. It uses TMDB for catalog data and provides a responsive React interface backed by a NestJS API.

## Screenshots

- [Discover page](docs/screenshots/home.png): trending titles, streaming providers, and recommendations on the home screen.
- [Movie details page](docs/screenshots/details.png): a movie page with overview, cast and crew, media, and similar movies.

## Features

- Discover movies, TV shows, and people through search with autocomplete and curated lists.
- Explore trending, popular, upcoming, and recently viewed titles.
- Get personalized movie and TV show recommendations based on your collection and viewing history.
- Read the latest English or Hungarian movie and TV news from multiple RSS publishers, with homepage highlights, category filters, and a dedicated masonry-style News page.
- Filter browse lists by genre, release year, rating, runtime, streaming provider, and availability type. See [Filters and sorting](docs/filters-and-sorting.md).
- Explore movie, TV show, person, season, and episode details, including cast, crew, and filmographies.
- Browse photo galleries in a zoomable lightbox, watch available trailers and videos, and discover related and similar titles.
- View regional streaming availability and optional IMDb ratings.
- Manage a personal Collection with Favorites, Watched, and Watchlist, stored locally in the browser without requiring an account.
- Customize content visibility, including watched titles and news.
- Choose English or Hungarian independently of the streaming region.
- Use responsive layouts with shared navigation, optimized image loading, and loading, empty, and error states.

## Technology

| Area | Stack |
| --- | --- |
| Web | React 19, TypeScript, React Router, SCSS, Vite+ |
| API | NestJS 11, TypeScript |
| Data | TMDB integration; optional OMDb ratings |
| Workspace | npm workspaces, Vite Task, shared `packages/contracts` |
| Quality | Vitest, React Testing Library, Jest, Oxlint, ESLint, Stylelint |

## Architecture

The web app calls the Movie Explorer API through its API client. NestJS controllers and services delegate catalog work to the provider boundary; the TMDB integration maps provider responses into shared application contracts. The browser never calls TMDB directly, and provider credentials stay on the API side.

## Getting started

Requirements: Node.js `>=24.11.0 <25` and npm `>=11.21.2 <12`.

```sh
npm install --global npm@11.21.2
npm ci
```

Copy `apps/api/.env.example` to `apps/api/.env` and set `TMDB_ACCESS_TOKEN`. `OMDB_API_KEY` is optional and enables IMDb ratings. The frontend uses `VITE_API_BASE_URL` to override its API address; see `apps/web/.env.example` for optional site metadata settings. Do not commit `.env` files.

Start both workspaces with `npm run dev`. Vite+ starts the API and waits for its `/health` response before starting the frontend, preventing startup proxy errors. The web app is at <http://localhost:5173>, the API at <http://localhost:5174>, and development Swagger UI at <http://localhost:5174/api-docs>. Vite proxies `/api` requests to the API; set `PORT` to use another local API port. See [development startup and configuration](docs/development.md#development) for readiness and troubleshooting details.

## Development commands

Run from the repository root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start web and API development servers |
| `npm run lint` | Lint workspaces and agent infrastructure |
| `npm run typecheck` | Type-check workspaces |
| `npm test` / `npm run coverage` | Run tests / coverage tasks |
| `npm run build` | Build workspaces |
| `npm run test:e2e` | Run mocked-provider API end-to-end tests |
| `npm run test:api:smoke` | Run tagged Bruno requests against a local API |
| `npm run test:api:regression` | Run isolated, credential-free Bruno API regression tests |
| `npm run test:api:live` | Run a small representative Bruno set against a local API and real integrations |
| `npm run test:api:live:full` | Run all live-compatible Bruno requests against a local API with a delay |
| `npm run test:api:contracts` | Check Bruno operations against the API inventory |
| `npm run check:changed` | Verify workspaces selected from changed files |
| `npm run check:all` | Run full verification |

These workspace tasks are orchestrated by Vite Task. The API e2e and Bruno regression suites use mocked providers and do not require TMDB credentials. Smoke requires a running local API; live commands require a local API with configured upstream integrations.

## Quality assurance and CI

GitHub Actions runs quality gates for static checks and security, coverage, builds, and API e2e; the aggregate `Quality Gates` check requires all lanes. See [CI workflow](.github/workflows/ci.yml). Changed-file verification is described in [agent engineering](docs/agent-engineering.md).

## Documentation

- [Documentation index](docs/README.md): architecture, development, TMDB integration, features, deployment, security, and roadmap
- [Web app](apps/web/README.md) and [API](apps/api/README.md)
- [Bruno API collection](bruno/README.md): local requests and API test commands
- [Agent engineering](docs/agent-engineering.md): [AGENTS.md](AGENTS.md), skills, workflows, changed-file verification, and full verification

## Credits and attribution

Movie and people metadata, images, and videos are provided by [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. IMDb ratings are optional and sourced through OMDb when configured.
