# Testing and verification

This document describes the test suites, where tests live, and how CI and local
checks fit together. For task-level check selection, see
[agent engineering](agent-engineering.md) and the
[verify-change skill](../.agents/skills/verify-change/SKILL.md).

## Test suites

| Workspace      | Framework                                     | Location                                   | Scope                                                                             |
| -------------- | --------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------- |
| API unit       | Jest with ts-jest                             | `apps/api/src/**/*.spec.ts` (48 files)     | Services, mappers, providers with mocked transport, validation, configuration     |
| API e2e        | Jest with Supertest                           | `apps/api/test/*.e2e-spec.ts` (12 files)   | HTTP behavior through Nest with a mocked TMDB provider; no network or credentials |
| Web            | Vitest 5 with React Testing Library and jsdom | `apps/web/src/**/*.test.ts(x)` (131 files) | Components, pages, stores, API client, validation, routing                        |
| Infrastructure | Node test runner                              | `infrastructure/aws/test/*.test.cjs`       | Stack, edge functions, package layout                                             |
| Lambda package | Node test runner                              | `infrastructure/aws/test/package.smoke.cjs` | ZIP contents, isolated production startup, HTTP behavior and missing credentials |
| Contracts      | Type-checking and lint only                   | `packages/contracts`                       | No runtime tests                                                                  |

API test files follow the `*.spec.ts` naming. Web test files use `*.test.ts` or
`*.test.tsx`. The web and API test suites are the source of behavioral coverage;
the e2e suite exercises the API without TMDB.

`npm run aws:test` builds the production Lambda artifact and runs its three
offline smoke tests. `check:all`, relevant `check:changed` selections, and the
main CI build lane run this command without AWS credentials.

The repository has no browser end-to-end framework or route-wide accessibility
scanner. Focused axe-core checks run in the web Vitest suite; see
[accessibility](accessibility.md) for their scope and manual verification status.

## Commands

```sh
npm test                      # all workspace test tasks
npm run coverage              # all workspace coverage tasks
npm run test:e2e              # API e2e suite (builds required workspaces first)
npm run check:changed         # checks for workspaces selected by changed files
npm run check:all             # full verification plan
npm run validate:agents       # agent skill and documentation reference checks
```

Coverage is reported but not gated: no coverage threshold is configured in the web,
API, or Jest configuration.

## Continuous integration

`.github/workflows/ci.yml` runs on pull requests and on pushes to `main`. It has three
lanes, and the aggregate `Quality Gates` job requires all of them to succeed.

| Lane              | Steps                                                       |
| ----------------- | ----------------------------------------------------------- |
| `static-security` | `npm audit --omit=dev`, `npm run lint`, `npm run typecheck` |
| `coverage`        | `npm run coverage`                                          |
| `build-e2e`       | `npm run build`, `npm run test:e2e`, `npm run aws:test`     |

The workflow ignores changes that touch only `README.md`, the app READMEs, or
`docs/**`. A documentation-only change therefore does not start CI. Run
`npm run validate:agents` and `git diff --check` locally before handing off such a change.

Other workflows:

| Workflow               | Trigger                                             | Purpose                                                                  |
| ---------------------- | --------------------------------------------------- | ------------------------------------------------------------------------ |
| `codeql.yml`           | Pull requests and pushes to `main`, plus a schedule | Static security analysis                                                 |
| `dependency-audit.yml` | Weekly schedule (Monday 02:45 UTC) and manual       | Full `npm audit`, including development dependencies                     |
| `deploy-aws.yml`       | Manual dispatch                                     | Repeats the quality chain, then deploys; see [deployment](deployment.md) |

## Local hooks

The Husky pre-commit hook runs `npm run lint:readability`, then lint-staged. For
changed web and API TypeScript files, lint-staged runs Oxlint, ESLint, and Oxfmt in
the owning workspace. For changed web styles, it runs Stylelint and Oxfmt. Hooks
are not a substitute for the full checks.

## Writing and changing tests

- Test observable behavior. Avoid tests that only mirror implementation details.
- Do not delete, skip, or weaken a failing test to make the suite pass. Fix the
  cause or report the failure.
- Keep API e2e tests on the mocked provider. Tests must not call TMDB or OMDb.
- Follow the [test-quality skill](../.agents/skills/test-quality/SKILL.md) when adding,
  removing, or reviewing tests.

## Known gaps

- No browser, responsive, or visual regression automation runs in the repository.
- Physical devices, screen readers, and real-browser matrices are not part of any suite.
- The API e2e suite does not cover the deployed CloudFront and API Gateway path.
