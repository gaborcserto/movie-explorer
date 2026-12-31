# Security

This document describes the implemented security controls, the trust boundaries, and
known gaps. It records what the code does; it is not a penetration test or a
compliance statement. Use the [security-review skill](../.agents/skills/security-review/SKILL.md)
for review work.

## Trust boundaries

| Boundary               | Trust               | Controls                                                        |
| ---------------------- | ------------------- | --------------------------------------------------------------- |
| Browser to API         | Untrusted input     | DTO validation, query guard, exact-origin CORS                  |
| API to TMDB and OMDb   | Untrusted responses | Response validation, mapping to contracts, timeouts, no retries |
| Browser `localStorage` | Untrusted on read   | Schema checks with fallback to defaults                         |
| Browser to CDN         | Public content      | Security headers, no-store for API responses                    |

Nothing in the application is authenticated. Every endpoint is public. Authentication
and per-user storage are planned future work; see the [roadmap](roadmap.md).

## Credentials and secrets

- `TMDB_ACCESS_TOKEN` and `OMDB_API_KEY` are read on the server only. The browser
  never receives them.
- TMDB requests send the token in the `Authorization: Bearer` header, never in a URL.
- `.env` files are ignored by Git. Only `apps/api/.env.example` and `apps/web/.env.example`
  are tracked, and they contain placeholders.
- The deployment reads the provider credentials from AWS Secrets Manager. See the
  note on Lambda environment variables under [limitations](#known-gaps).
- Do not put provider credentials in logs, responses, or documentation.

## Input validation

- The API applies a global `ValidationPipe` and DTOs with class-validator rules.
- `POST /recommendations/personalized` uses `whitelist` and `forbidNonWhitelisted`.
  Its arrays are bounded: at most three seed IDs, at most 1000 exclusion IDs, and no
  duplicates. Unknown body fields and query parameters are rejected.
- `language` must be `en-US` or `hu-HU`, and `watchRegion` must be two uppercase letters.
  The request middleware rejects other values before a controller runs.
- Route IDs are validated as positive integers, and discovery sections and recommendation
  categories are checked against fixed lists.
- Provider responses are validated with `validateBody` functions before mapping. An
  unexpected page number or missing field produces a `502`.
- The web app validates API responses in `apps/web/src/util` before rendering them.
- News feeds are application-configured HTTPS URLs; request parameters cannot supply a feed URL.
  Redirects stay on the original HTTPS host, XML responses are capped at 1 MiB and checked
  before parsing, and DTD/entity declarations are rejected. Article and image links must use
  HTTPS, image hosts are source-scoped, and summaries are reduced to plain text before React
  renders them. Article images are loaded from publishers and are not proxied or stored.
- Browser storage is read with schema checks. Invalid or unrecognized values fall back
  to defaults, and the Library migrates older schemas with backups.

## Error exposure

- Provider failures return generic messages such as `Movie provider request failed`.
  Status classification is kept, and the operation name and upstream status go to the
  server log.
- Rate-limit responses pass through with `Retry-After`, validated to a safe integer range.
- Unhandled errors use the Nest default response, which does not include a stack trace.
- News returns normalized application contracts. Individual source failures are not exposed as
  provider details; available feeds continue, and a cold total outage returns a generic 502.
- Swagger is disabled in production unless `SWAGGER_ENABLED=true` is set.

## Headers and CORS

API responses include:

| Header                        | Value                                    |
| ----------------------------- | ---------------------------------------- |
| `X-Content-Type-Options`      | `nosniff`                                |
| `X-Robots-Tag`                | `noindex`                                |
| `X-Powered-By`                | Removed                                  |
| `Access-Control-Allow-Origin` | Only the exact origins in `CORS_ORIGINS` |

Personalized recommendation responses send `Cache-Control: private, no-store`. Random
recommendation responses send `no-store`.

CloudFront adds a response headers policy with HSTS, `X-Content-Type-Options`,
frame denial, a strict referrer policy, and `Content-Security-Policy-Report-Only`. The
report-only policy restricts scripts to `'self'`, frames to YouTube's no-cookie domain,
and images to TMDB and YouTube image hosts. It is not enforced; see [known gaps](#known-gaps).

Search and library pages send `noindex, follow` through an edge function.

## Privacy

- The Library, preferences, and saved services stay in `localStorage`.
- The personalized recommendation request sends only title IDs. The endpoint is
  documented as not logging or persisting preferences.
- Clearing site data removes all local state.

## Rate limiting and abuse

- The application has no request rate limiter.
- The Lambda reserved concurrency of 5 limits parallel executions.
- TMDB and OMDb rate limits are returned as `429` with `Retry-After`.
- Upstream calls are bounded by timeouts and in-flight request sharing, not by per-client quotas.

## Dependency and code scanning

- CI runs `npm audit --omit=dev` on every change.
- A scheduled workflow runs a full `npm audit` each week.
- A CodeQL workflow scans pull requests and pushes to `main`.
- Dependency updates are handled through Dependabot and the
  [dependency-update workflow](../.agents/workflows/dependency-update.md).

## Known gaps

These are recorded as findings. They are not fixed in this documentation work.

| Gap                                                                  | Effect                                                                                                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Content-Security-Policy is report-only                               | Violations are reported, not blocked. `style-src` allows `'unsafe-inline'`.                                                          |
| Lambda environment holds the resolved TMDB and OMDb secrets          | Principals who can read the function configuration can read the values. Moving them to runtime retrieval would remove this exposure. |
| No application-level rate limiting and no WAF in the stack           | Abuse is limited only by Lambda concurrency and upstream quotas.                                                                     |
| No authentication or authorization                                   | Acceptable for the guest-only scope. Required before any per-user data.                                                              |
| `TMDB_LANGUAGE` and `TMDB_REGION` apply only without request context | Operators may expect them to set defaults; see [development](development.md#environment-variables).                                  |
