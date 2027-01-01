# Deployment

This document describes what the repository builds, what configuration the runtime
needs, and the AWS infrastructure and release workflow it defines.

AWS is the planned production target. The repository contains the CDK stack and the
release workflow, but this document does not establish that an AWS environment exists,
is deployed, or has been smoke-tested. Treat live deployment as unverified until a
separately authorized environment check is recorded in the [roadmap](roadmap.md).

## Build outputs

| Workspace            | Command                                               | Output                                      |
| -------------------- | ----------------------------------------------------- | ------------------------------------------- |
| `packages/contracts` | `npm run build --workspace @movie-explorer/contracts` | Type declarations                           |
| `apps/api`           | `npm run build --workspace @movie-explorer/api`       | `apps/api/dist` (Nest build)                |
| `apps/web`           | `npm run build --workspace @movie-explorer/web`       | `apps/web/dist` (after type-checking)       |
| `infrastructure/aws` | `npm run aws:package`                                 | `infrastructure/aws/.artifacts/backend.zip` |

Run `npm run build` from the root to build all workspaces in dependency order.

`npm run aws:test` packages the API from the production API and contracts
workspaces, then runs the three offline Lambda package smoke tests. The package
install omits development dependencies and the ZIP includes only compiled API
files and production dependencies. Run this command before AWS synthesis or
deployment; it needs no provider credentials or AWS access.

The CDK stack stages `Code.fromAsset` through an S3 asset, so Lambda's 50 MB
direct-upload ZIP limit does not apply. The extracted ZIP is 49,736,000 bytes;
the ZIP and Lambda Web Adapter layer together must stay within Lambda's 250 MiB
uncompressed package limit.

The API starts from compiled output with `node dist/main` (`start:prod`). Set
`NODE_ENV=production` and the other production variables before starting it.

## Runtime requirements

- Node.js 24, matching `.nvmrc`.
- A TMDB read access token. The API will not load its TMDB configuration without one.
- Optional OMDb key for IMDb ratings.
- Network access from the API to `api.themoviedb.org` and `image.tmdb.org`, and to
  `omdbapi.com` when OMDb is enabled.

### Production API settings

| Variable            | Recommended production value                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `NODE_ENV`          | `production`. Disables Swagger and cross-origin access unless configured.                          |
| `PORT`              | Listener port. Defaults to `4000`.                                                                 |
| `HOST`              | `0.0.0.0` in a container                                                                           |
| `CORS_ORIGINS`      | Exact frontend origins, or empty when the frontend and API share an origin through a reverse proxy |
| `SWAGGER_ENABLED`   | `false`, or unset in production                                                                    |
| `TMDB_ACCESS_TOKEN` | Provided by the secret store; never committed                                                      |
| `OMDB_API_KEY`      | Optional; provided by the secret store                                                             |

See [development](development.md#environment-variables) for the complete list and
defaults.

### Health checks

- `GET /health` and `GET /api/health` return `{"status":"ok"}` without calling TMDB.
- Use these for liveness and reverse-proxy checks. The release workflow uses
  `/api/health` through the public origin as a smoke test.

### Web production build

| Variable                | Production value                                                                  |
| ----------------------- | --------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`     | Empty for same-origin `/api`, or the public API origin                            |
| `VITE_SITE_URL`         | Public frontend origin. Empty produces a `noindex` preview build with no sitemap. |
| `VITE_SOCIAL_IMAGE_URL` | Optional absolute URL of an approved, public sharing image                        |

With `VITE_SITE_URL` set, the build writes `robots.txt` that references
`sitemap.xml`, and a sitemap that contains the home page. Without it, `robots.txt`
disallows indexing.

## AWS infrastructure

The CDK app in `infrastructure/aws` defines one stack, `MovieExplorer`.

| Resource         | Configuration                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend bucket  | S3, server-side encryption, noncurrent versions expire after 30 days                                                                                       |
| Distribution     | CloudFront serving the bucket at the site domain. `/api` and `/api/*` route to the API. API caching is disabled.                                           |
| Edge functions   | Viewer-request function for SPA routing; viewer-response function for SEO headers                                                                          |
| Response headers | HSTS, `X-Content-Type-Options`, frame denial, referrer policy, and a Content-Security-Policy in report-only mode. See [security](security.md).             |
| API              | API Gateway HTTP API with access logs and a stage                                                                                                          |
| Backend          | Lambda, Node.js 24 on ARM64, 512 MB, 28-second timeout, reserved concurrency of 5. Runs the NestJS app through the Lambda Web Adapter.                     |
| Secrets          | Reads one Secrets Manager secret. `TMDB_ACCESS_TOKEN` and `OMDB_API_KEY` are resolved into the Lambda environment.                                         |
| Logging          | Log groups for API and function logs                                                                                                                       |
| Alarms           | Lambda errors, Lambda throttles, and API 5xx errors. Each has a threshold of 5 per evaluation period and notifies an SNS topic with an email subscription. |

The Lambda environment sets `CORS_ORIGINS` to empty (same origin), `SWAGGER_ENABLED`
to `false`, and `NODE_ENV` to `production`.

### CDK inputs

| Variable                 | Default                               | Purpose                                               |
| ------------------------ | ------------------------------------- | ----------------------------------------------------- |
| `AWS_REGION`             | `eu-central-1`                        | Deployment region                                     |
| `AWS_SITE_DOMAIN`        | none                                  | Site domain name (a DNS hostname)                     |
| `AWS_CERTIFICATE_ARN`    | none                                  | Certificate for the site domain                       |
| `AWS_CREDENTIALS_SECRET` | `movie-explorer/provider-credentials` | Secrets Manager secret name                           |
| `AWS_ALARM_EMAIL`        | none                                  | Email address for alarm notifications                 |
| `AWS_RELEASE_ID`         | `local`                               | Release identifier, normally the Git commit SHA in CI |

### Bootstrap

`infrastructure/aws/bootstrap.cfn.json` is a manual administrator template. It creates
the deployment role for GitHub OIDC. The description states that it is never deployed
by the application workflow and that it requires an existing GitHub OIDC provider.

## Release workflow

`.github/workflows/deploy-aws.yml` is started manually. It runs only on `main`, and
only when the repository variable `AWS_DEPLOY_ENABLED` is `true`.

1. **Quality.** Installs dependencies, audits production dependencies, runs lint,
   typecheck, tests, coverage, build, and the API e2e suite. Then it packages the
   backend, runs the packaging tests, synthesizes the stack, and checks `git diff --check`.
2. **Deploy.** Requires `AWS_DEPLOY_ROLE_ARN` and `AWS_ALARM_EMAIL`. It authenticates
   through OIDC, deploys the stack, and reads its outputs.
3. **Frontend.** Builds the web app with `VITE_API_BASE_URL` empty and `VITE_SITE_URL`
   set to the deployed origin. It uploads hashed assets with a one-year immutable cache
   policy, then uploads the other files with `no-cache`.
4. **Invalidation.** Invalidates `/index.html`, `/robots.txt`, and `/sitemap.xml`.
5. **Smoke check.** Requests `<site>/api/health` with retries.
6. **Artifacts.** Keeps the backend zip, stack outputs, CDK output, and the frontend
   build for 30 days so a previous release can be redeployed.

The workflow uses the `aws-production` environment and a concurrency group that does
not cancel running deployments.

Required repository configuration for the workflow: the `AWS_DEPLOY_ENABLED` variable,
`AWS_DEPLOY_ROLE_ARN`, and `AWS_ALARM_EMAIL`. Optional variables override the region,
secret name, site domain, and certificate ARN.

## Operations

- Alarm emails come from the SNS topic. Confirm the subscription after the first deployment.
- Use the stored release artifacts to roll back the frontend and backend.
- Check the API Gateway and Lambda metrics after a deployment.

## Limitations and open items

- Live deployment is not verified by this repository. No deployed endpoint is recorded here.
- The Lambda function receives `TMDB_ACCESS_TOKEN` and `OMDB_API_KEY` as resolved
  environment variables. Anyone who can read the function configuration can read them.
- Reserved concurrency of 5 caps concurrent API executions. Requests beyond that are throttled.
- The stack has no WAF and no application-level rate limiting. See [security](security.md).
- Cold-start and TMDB latency have not been measured in this repository.
