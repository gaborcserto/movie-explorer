# Bruno API collection

Bruno is the version-controlled API client and functional request collection
for Movie Explorer. The collection uses Bruno's current OpenCollection YAML
format and targets only the NestJS application API. TMDB and OMDb credentials
remain in the API process.

## Open and run requests

Open the `bruno/` directory in Bruno Desktop. Select `Local` for direct API
requests or `Local Proxy` to send `/api` requests through Vite. Start the API
with `npm run dev`; it listens on `http://localhost:5174` by default, and Vite
listens on `http://localhost:5173`. If `PORT` changes, update the selected
environment's `baseUrl` to match. `Local Proxy` uses the Vite origin and needs
the frontend proxy running.

The checked-in environments contain only safe local defaults. They define
`baseUrl`, `language`, `region`, `page`, `movieId`, `tvId`, `seasonNumber`,
`episodeNumber`, `personId`, and `providerId`. Change values in Bruno or pass
CLI overrides; do not save credentials in the collection.

Run an individual request in Desktop, or use these root commands:

```text
npm run test:api:contracts
npm run test:api:smoke
npm run test:api:regression
npm run test:api:live
npm run test:api:live:full
```

| Command | Purpose | Running API | External network | Credentials | CI |
| --- | --- | --- | --- | --- | --- |
| `npm run test:api:contracts` | Check route method/path inventory and required collection variables | No | No | No | Yes |
| `npm run test:api:smoke` | Run 7 essential requests for quick local verification | Yes, local | Yes, TMDB and RSS | TMDB token; OMDb optional | No |
| `npm run test:api:regression` | Run 19 deterministic requests with controlled providers | No; starts an isolated Nest app | No | No | Yes |
| `npm run test:api:live` | Run 11 representative health, catalog, search, ratings, recommendation, and RSS requests | Yes, local | Yes | TMDB token; OMDb optional | No |
| `npm run test:api:live:full` | Run all 55 live-compatible requests with 150 ms between requests; skips personalized recommendations | Yes, local | Yes | TMDB token; OMDb optional | No |

Smoke and live modes use the checked-in `Local` environment and reject a
non-loopback `BRUNO_BASE_URL`. Live modes are opt-in. The full mode excludes
requests tagged `fixture-only` or `unsafe-live`; the personalized request is
marked `unsafe-live` because it can fan out to multiple provider calls. Bruno
stops on the first failure and reports requests it skipped after that failure.

The contract check compares collection methods and normalized paths with the
canonical operations inventory documented by the API E2E Swagger contract
test. The Swagger alias `GET /api/health` is intentionally excluded from the
OpenAPI document and has a separate Bruno request. Inventory coverage does not
validate request or response schemas.

The deterministic runner boots the real Nest HTTP pipeline with fixture
providers on an OS-assigned loopback port. It uses no external credentials and
does not depend on a developer server. The separate `npm run test:e2e` command
continues to run the full backend HTTP suite. Cache internals remain covered by
focused Jest tests because reliable cache assertions need controlled upstream
call counts and clocks.

Bruno CLI 4.4.0 may display `Assertions 0/0` in its final summary even when
request test blocks ran. Use the per-request test results and process exit code
to verify runs; the collection currently contains 155 assertion expressions.

Bruno CLI 4.4.0 is the latest published release in the current registry
snapshot. Its pinned Faker, CSV, Cheerio/parser, and UUID dependency lines have
development-only advisories without compatible patched versions in those
declared ranges. Keep the CLI update under review and recheck these paths when a
compatible Bruno release is published; do not override these dependencies
across major versions without verifying Bruno's support.

## Maintain the collection

When adding an API operation, update its Swagger decorators and add a Bruno
request in the matching domain folder. Update `scripts/bruno-contracts.cjs`
when the public operation inventory changes. Tag requests `regression` only
when they are safe against the isolated fixture server; add the tag to the
appropriate fixture provider override and use exact fixture expectations. Tag
a small, quota-conscious representative subset `live`; mark requests that
should not run in the full live mode `unsafe-live`. For contract changes,
update request assertions and the relevant Jest E2E tests together. Remove
obsolete requests when routes are removed. Avoid exact live rankings, counts,
dates or URLs.

Use the API's actual DTO validation and error mapping when adding negative
cases. News is RSS-backed and may return `partial`; assertions should not rely
on article titles or publication dates. Do not commit access tokens, API keys,
cookies, authorization headers, personal environment files or generated
reports. Existing mocked-provider tests remain separate from Playwright
browser tests; Bruno checks API behavior without exercising the UI.

## Troubleshooting

- Connection refused: start the API and check `PORT` and `baseUrl`.
- `Local Proxy` fails: start Vite and check its proxy target matches the API
  port.
- Provider errors in live runs: check backend environment configuration and
  upstream availability; do not treat a live upstream failure as deterministic
  application regression evidence.
- Missing or stale requests: run `npm run test:api:contracts` and compare the
  route with Swagger and the controller before editing the collection.
