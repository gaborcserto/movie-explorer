# Development

This guide covers local setup, configuration, and the commands used during development.
Verification and CI are described in [testing](testing.md).

## Requirements

- Node.js `>=24.11.0 <25` (see `.nvmrc`).
- npm `>=11.21.2 <12`. CI installs `npm@11.21.2` explicitly.

## Setup

```sh
npm install --global npm@11.21.2
npm ci
cp apps/api/.env.example apps/api/.env
```

Set `TMDB_ACCESS_TOKEN` in `apps/api/.env`. Keep `.env` files out of version control;
the repository ignores them and tracks only the `.env.example` files.

`npm ci` runs the `prepare` script, which installs the Husky pre-commit hook.

Start both workspaces from the repository root:

```sh
npm run dev
```

| Service                   | URL                              |
| ------------------------- | -------------------------------- |
| Web app (Vite dev server) | <http://localhost:5173>          |
| API                       | <http://localhost:4000>          |
| Swagger UI (development)  | <http://localhost:4000/api-docs> |

To start one workspace, use `npm run start:dev --workspace @movie-explorer/api` or
`npm run dev --workspace @movie-explorer/web`.

## Environment variables

### API (`apps/api/.env`)

Template: [`apps/api/.env.example`](../apps/api/.env.example).

| Variable                  | Default                                                   | Purpose                                                                                                                              |
| ------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `TMDB_ACCESS_TOKEN`       | none (required)                                           | TMDB read access token. Configuration loading fails with `Missing required TMDB_ACCESS_TOKEN environment variable` when it is empty. |
| `TMDB_API_BASE_URL`       | `https://api.themoviedb.org/3`                            | TMDB API base URL                                                                                                                    |
| `TMDB_IMAGE_BASE_URL`     | `https://image.tmdb.org/t/p/w500`                         | Image base URL for mapped poster, backdrop, and profile paths                                                                        |
| `TMDB_LANGUAGE`           | `en-US`                                                   | Fallback language when no request context exists (see note below)                                                                    |
| `TMDB_REGION`             | unset                                                     | Fallback region when no request context exists (see note below)                                                                      |
| `TMDB_REQUEST_TIMEOUT_MS` | `8000`                                                    | Per-request TMDB timeout; accepts `1` to `60000`                                                                                     |
| `OMDB_API_KEY`            | unset                                                     | Enables IMDb ratings through OMDb when set                                                                                           |
| `OMDB_API_URL`            | `https://www.omdbapi.com/`                                | OMDb endpoint                                                                                                                        |
| `PORT`                    | `4000`                                                    | Listener port (`1` to `65535`)                                                                                                       |
| `HOST`                    | unset                                                     | Listener address; use `0.0.0.0` in a container                                                                                       |
| `NODE_ENV`                | unset                                                     | `production` disables Swagger and cross-origin access by default                                                                     |
| `CORS_ORIGINS`            | local frontend origins in development; none in production | Comma-separated exact origins with no trailing slash. An empty value suits a same-origin reverse proxy.                              |
| `SWAGGER_ENABLED`         | `true` in development, `false` in production              | Set `true` or `false` to override                                                                                                    |

Process environment variables override values read from `apps/api/.env`.

Request language and region come from the `language` and `watchRegion` query
parameters, which default to `en-US` and `US`. `TMDB_LANGUAGE` and `TMDB_REGION`
apply only when no request context is present, so they rarely change API responses.
Check the behavior in [TMDB integration](tmdb-integration.md) before relying on them.

### Web (`apps/web/.env`)

Template: [`apps/web/.env.example`](../apps/web/.env.example). Vite reads these at build time.

| Variable                | Default                                                           | Purpose                                                                                     |
| ----------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`     | `http://localhost:4000` in development; same-origin in production | API origin without a path. Empty in production means same-origin `/api`.                    |
| `VITE_SITE_URL`         | empty                                                             | Public origin for canonical URLs and the sitemap. Empty produces a `noindex` preview build. |
| `VITE_SOCIAL_IMAGE_URL` | empty                                                             | Absolute URL of a publicly accessible social-sharing image                                  |

Restart the Vite dev server after changing a `VITE_` value.

## Commands

Run these from the repository root.

| Command                                          | Purpose                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `npm run dev`                                    | Start the web and API development servers                                         |
| `npm run build`                                  | Build every workspace that defines a build task                                   |
| `npm run lint`                                   | Readability check, agent validation, and workspace linters                        |
| `npm run typecheck`                              | Type-check workspaces                                                             |
| `npm test`                                       | Run unit and component tests                                                      |
| `npm run coverage`                               | Run tests with coverage                                                           |
| `npm run test:e2e`                               | Build dependencies and run the mocked-provider API e2e suite                      |
| `npm run validate:agents`                        | Validate agent skills, local Markdown references, and root script references      |
| `npm run check:changed`                          | Verify workspaces selected from changed files                                     |
| `npm run check:all`                              | Run the full verification plan                                                    |
| `npm run aws:package` / `aws:synth` / `aws:test` | Package the Lambda backend, synthesize the CDK stack, or run infrastructure tests |

`check:changed` accepts `-- --base <ref>` to include committed branch changes and
`-- --dry-run` to print the plan without running it.

Workspace-specific commands:

```sh
npm run lint --workspace @movie-explorer/web
npm run typecheck --workspace @movie-explorer/web
npm test --workspace @movie-explorer/web
npm run test:coverage --workspace @movie-explorer/web
npm run lint --workspace @movie-explorer/api
npm test --workspace @movie-explorer/api
npm run test:coverage --workspace @movie-explorer/api
npm run test:e2e --workspace @movie-explorer/api
```

Tasks are orchestrated by Vite Task, and `vite.config.*` files declare task
dependencies and cache inputs.

## Troubleshooting

| Symptom                                                        | Likely cause and fix                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| API fails at startup with `Missing required TMDB_ACCESS_TOKEN` | Set the token in `apps/api/.env`.                                                             |
| Browser shows a CORS error                                     | Add the exact frontend origin, with scheme and port and no trailing slash, to `CORS_ORIGINS`. |
| API responds `400 Unsupported language or watchRegion`         | Use `en-US` or `hu-HU` for `language`, and a two-letter uppercase code for `watchRegion`.     |
| Swagger UI is not available                                    | It is disabled when `NODE_ENV=production`. Set `SWAGGER_ENABLED=true` to enable it.           |
| Web app calls the wrong API                                    | Set `VITE_API_BASE_URL` in `apps/web/.env` and restart the dev server.                        |
| Pre-commit hook does not run                                   | Run `npm ci` or `npm run prepare` to install Husky hooks.                                     |
