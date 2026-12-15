# Movie Explorer

<img src="apps/web/public/movie-explorer-logo.svg" alt="Movie Explorer" width="110">

Movie Explorer is a full-stack application for discovering and exploring movies, TV series, and people. It uses TMDB for catalog data and provides a responsive React interface backed by a NestJS API.

## Screenshots

- [Discover page](docs/screenshots/home.png): trending titles, streaming providers, and recommendations on the home screen.
- [Movie details page](docs/screenshots/details.png): a movie page with overview, cast and crew, media, and similar movies.

## Features

- Discover movies, series, and people; search with autocomplete and filter results.
- Filter browse lists by genre, release year, rating, runtime, streaming provider, and availability type.
- Open movie, series, person, season, and episode details, including cast, crew, and person filmographies.
- Browse photo galleries in a zoomable lightbox, watch available videos, and explore related, similar, and recommended titles.
- View regional streaming availability and optional IMDb ratings.
- Save movies and series to a guest Library (Favorites, Watched, and Watchlist), stored in browser local storage.
- Choose English or Hungarian and a separate streaming region.
- Use responsive layouts with loading, empty, and error states.

## Browse filters

Filters & Sort applies to the Movies and Series browse lists. Text search keeps its own filters.

| Filter | Movies | Series | Text search |
| --- | --- | --- | --- |
| Genre (multi-select) | Yes, all selected genres must match (TMDB AND) | Yes, all selected genres must match (TMDB AND) | Movies only; any selected genre matches (local OR) |
| Release year range | Yes, by primary release date | Yes, by first air date | Single year only |
| TMDB rating range | Yes | Yes | Minimum only (movies) |
| Runtime range (minutes) | Yes | No: episode runtime is not comparable to movie runtime | No |
| Streaming providers | Yes, any selected provider (TMDB OR) in the header region | Yes | No |
| Availability (subscription, free, ads, rent, buy) | Yes, in the header region | Yes | No |
| My services | Yes, uses saved services for the header region | Yes | No |
| Sort by and direction | Yes, TMDB sorts the full result set | Yes, TMDB sorts the full result set | Relevance only |

Limitations:

- TMDB discover endpoints accept no search text, so advanced filters are not applied to text search results; the API rejects that combination.
- Provider selections are tied to the streaming region they were chosen in. A selection from another region is ignored rather than reused.
- Age certification, country of origin, and original language filters are not available yet.
- Watched titles can be hidden with the Navigation Drawer Watched control. Hiding happens on the client after TMDB pages load, so the list fetches further pages (up to three automatically) when hidden titles leave a short page. Homepage sections, recommendations, and streaming discovery are not yet filtered.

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

Start both workspaces with `npm run dev`. The web app is at <http://localhost:5173>, the API at <http://localhost:4000>, and development Swagger UI at <http://localhost:4000/api-docs>.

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
| `npm run check:changed` | Verify workspaces selected from changed files |
| `npm run check:all` | Run full verification |

These workspace tasks are orchestrated by Vite Task. The API e2e suite uses a mocked provider and does not require TMDB credentials.

## Quality assurance and CI

GitHub Actions runs quality gates for static checks and security, coverage, builds, and API e2e; the aggregate `Quality Gates` check requires all lanes. See [CI workflow](.github/workflows/ci.yml). Changed-file verification is described in [agent engineering](docs/agent-engineering.md).

## Documentation

- [Web app](apps/web/README.md) and [API](apps/api/README.md)
- [Agent engineering](docs/agent-engineering.md): [AGENTS.md](AGENTS.md), skills, workflows, changed-file verification, and full verification

## Credits and attribution

Movie and people metadata, images, and videos are provided by [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. IMDb ratings are optional and sourced through OMDb when configured.
