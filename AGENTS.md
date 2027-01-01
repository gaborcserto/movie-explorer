# Movie Explorer agent guide

Movie Explorer is a full-stack movie search and browsing application. The
repository is an npm workspace monorepo orchestrated by Vite Task. Preserve
working behavior and keep changes focused; this file is repository context,
not a general development handbook.

## Repository boundaries

- `apps/web` is the React 19, TypeScript, Vite, React Router, and SCSS
  frontend. It owns browser UI, URL-persisted search/filter state, and the
  API client in `src/util/apiUtils.ts`.
- `apps/api` is the NestJS API. Controllers under `src/movies` handle HTTP,
  services delegate application behavior, and `MovieProvider` is the provider
  boundary.
- `apps/api/src/integrations/tmdb` is the TMDB integration. It owns TMDB
  configuration, external response types, HTTP calls, and mapping to the
  application's movie models. `apps/api/src/integrations/omdb` is the optional
  OMDb adapter for IMDb ratings and follows the same provider boundary.
- `packages/contracts` is the intentionally shared public TypeScript contract
  package. Both apps consume its movie query and response types. Keep it free
  of app-specific implementation details.

The frontend must call the application API rather than TMDB directly. The API
must map TMDB responses to application-owned contracts and must not expose the
TMDB access token or raw provider response shapes.

## Commands

Install from the repository root with `npm install` (CI uses `npm ci`). Root
commands run the matching workspace tasks through Vite Task:

```text
npm run check:changed
npm run check:all
npm run validate:agents
npm run dev
npm run lint
npm run typecheck
npm test
npm run coverage
npm run build
npm run test:e2e
npm run test:api:smoke
npm run test:api:regression
npm run test:api:live
npm run test:api:live:full
npm run test:api:contracts
```

The root `test:e2e` command targets `@movie-explorer/api`; it builds required
workspaces and runs the mocked-provider NestJS e2e suite. The CI quality gate
runs lint, typecheck, coverage, build, e2e, and Lambda package smoke checks.
Task dependencies in workspace `vite.config.*` files are part of that ordering.

Useful narrower commands are:

```text
npm run lint --workspace @movie-explorer/web
npm run typecheck --workspace @movie-explorer/web
npm test --workspace @movie-explorer/web
npm test --workspace @movie-explorer/api
npm run test:coverage --workspace @movie-explorer/web
npm run test:coverage --workspace @movie-explorer/api
npm run start:dev --workspace @movie-explorer/api
```

The web lint command includes Oxlint, ESLint, TypeScript, Oxfmt, and Stylelint. API lint runs Oxlint,
ESLint, and Oxfmt. Workspace lint also runs the shared readability check.
Contracts and infrastructure lint check Oxfmt using the API configuration.
Frontend tests use Vitest and React Testing Library; API unit and e2e tests use
Jest. API source tests are `*.spec.ts`; frontend tests are `*.test.ts` or
`*.test.tsx`. Pre-commit uses Husky and lint-staged for changed web/API
TypeScript and web style files; the staged commands use Oxfmt. The API also exposes `npm run format --workspace
@movie-explorer/api` for formatting its source and e2e files.

## Coding conventions

- Inspect the existing implementation, tests, configuration, and neighboring
  patterns before changing architecture. Preserve existing behavior unless a
  change is explicitly required.
- When writing or modifying `.ts` or `.tsx` files, follow the readability and
  maintainability conventions in [.agents/skills/code-readability/SKILL.md](.agents/skills/code-readability/SKILL.md) from implementation
  through final review, including its size and complexity review signals for
  oversized files, functions, components, services, and providers. For React,
  NestJS, or other focused work, use it alongside the relevant implementation
  skill.
- Prefer simple, explicit, readable, and maintainable solutions. Apply DRY, KISS, YAGNI, SOLID, and separation of concerns pragmatically: avoid hypothetical requirements, unnecessary layers, and abstractions added only to satisfy a principle. Extract or reuse code when it removes meaningful duplication, clarifies responsibility, or improves testability and maintenance; repeated lines do not automatically need a shared utility, and local solutions are preferable when sharing would create coupling.
- Keep changes small, focused, readable, and reviewable. Prefer descriptive names and focused functions/components over clever code. Favor straightforward implementations with few moving parts; optimize when requirements or measurable evidence justify it.
- Prefer existing local patterns when they are still appropriate. Introduce
  an abstraction only when it solves a concrete problem; avoid unnecessary
  wrappers, factories, generic utilities, speculative abstractions, dead code,
  and generated-looking AI boilerplate.
- Do not invent APIs, package APIs, configuration options, environment
  variables, framework behavior, database fields, endpoints, or requirements.
  Verify library APIs and project conventions before using them.
- Avoid `any` and unnecessary type assertions. Prefer inference, explicit
  domain types, or `unknown` with proper narrowing. Do not silence TypeScript,
  ESLint, or Stylelint errors merely to make checks pass.
- Validate untrusted or external data at system boundaries. Preserve the
  existing SCSS behavior; do not replace the styling system as unrelated
  modernization.
- Avoid obvious performance regressions, but do not introduce complex
  optimizations without evidence of a real problem.

### Frontend conventions

- Keep API communication behind the existing service boundary rather than
  embedding HTTP details in UI components. Do not hardcode backend URLs;
  use environment-based configuration and safe `.env.example` files.
- Use React Router and URL parameters for shareable search, filtering,
  sorting, pagination, and selected-resource state where appropriate. Use
  local React state for local UI state and avoid storing the same state in
  multiple places without a clear reason.
- Prefer semantic HTML, native controls, keyboard accessibility, and visible
  focus behavior. Add ARIA only when native semantics are insufficient. Apply
  the accessibility checklist in react-development to every UI change.
- Keep components focused and do not rename files or components mechanically.

### Backend and API conventions

- Keep the responsibility flow clear: controller -> service -> provider or
  integration. Keep controllers thin, use NestJS dependency injection and
  module boundaries, and keep application logic in services where appropriate.
- Validate request DTOs. Separate query, request, response, and integration
  models when that improves clarity, and use explicit application-owned
  response contracts.
- Keep external integrations isolated from application/domain logic. Do not
  expose third-party response structures directly from the Movie Explorer API.
- Improve error handling without replacing useful errors with generic ones,
  while avoiding sensitive implementation details in client responses.

### Shared contracts

Use `packages/contracts` only for intentionally shared public contracts. When a
contract changes, inspect and update the backend implementation, frontend
consumers, and relevant tests together. Do not move backend implementation
types there merely to share code, and keep provider-specific TMDB types inside
the TMDB integration.

## Testing expectations

- Existing tests are valuable; preserve them unless they are intentionally
  replaced. Add or update tests when changing user-facing behavior or
  business logic.
- Prefer observable behavior over tests that only mirror implementation
  details. Add tests for important behavior that is currently untested, but
  do not chase arbitrary 100% coverage.
- Do not delete, disable, weaken, or bypass a failing test merely to make the
  suite pass. Report checks that could not be verified.
- New public API operations require Bruno requests. Update requests and
  assertions for contract changes and remove requests for removed operations.
  Keep Swagger and Bruno consistent, run deterministic API regressions after
  backend contract changes, and keep live checks explicitly opt-in. Never
  commit credentials or remove existing unit and integration test coverage.
- Run the narrowest relevant check first. For broader changes, also run the
  relevant lint, typecheck, tests, coverage, build, and e2e checks.

## Working rules

### Repository discovery

- Prefer Git-aware discovery (`git ls-files` and `rg --files`) scoped to the
  relevant application directories; respect `.gitignore` and exclude
  dependencies, generated output, caches, and `.git`.
- Do not dump repository trees. Limit search output, narrow searches
  progressively, and inspect specific files only when relevant.
- Git-ignored documentation such as `.notes` may be inspected or deliberately
  edited when the task requests it; ignored files may be examined when the task
  specifically requires them.

- Keep changes scoped; do not change application functionality or UI while
  working on tooling or documentation tasks.
- Run the narrowest useful check while iterating, then broaden verification
  when the change crosses workspaces, contracts, dependencies, or tooling.
- Review the diff and run `git diff --check` before handoff. Do not edit
  `dist`, `coverage`, `node_modules`, or other generated output.

## Dependencies, configuration, and secrets

Make the smallest dependency change needed, review major-version breaking
changes, and update `package-lock.json` only when dependencies or workspace
tooling intentionally change. Dependabot handles routine updates; major or
otherwise risky upgrades are manual and should be verified broadly.

Do not blindly upgrade every dependency at once. Keep dependency upgrades
separate from unrelated refactoring when practical, remove dependencies that
are no longer used, and do not add a dependency when the language, platform,
framework, or existing stack already provides a reasonable solution. Keep the
application working between modernization phases whenever practical.

Use the safe examples in `apps/api/.env.example` and `apps/web/.env.example`.
The API reads `TMDB_ACCESS_TOKEN`, optional `TMDB_*` settings, and the optional
`OMDB_API_KEY`/`OMDB_API_URL`; the frontend uses `VITE_API_BASE_URL`. Never
hardcode or expose provider credentials, commit `.env` files, log secrets, or
place production values in examples.

## Documentation and agent behavior

Keep the root `README.md` aligned with the actual project purpose,
architecture, setup, environment variables, scripts, testing, API usage, and
development workflow. Do not leave generated framework README content as the
primary project documentation; use comments for important reasoning rather
than restating code.
Keep public, maintained technical documentation in `docs/`. Keep internal
account setup, personal cost planning, temporary research, audits, and agent
checkpoints in `.notes/`. Stable deployment architecture and operations may
remain public when they contain no sensitive configuration. Avoid duplicate
documentation and broken references; do not publish local-only files merely to
make links work.

Inspect only files relevant to the requested change before expanding scope,
and avoid reading generated output, caches, dependencies, or unrelated files
unless necessary. Reuse repository conventions, do not repeatedly run the
full suite after minor edits, and keep final reports concise and evidence
based.

Do not stage, create pull requests, rewrite history, commit, or push unless the
user explicitly requests it. Avoid unrelated cleanup, broad formatting, and changes outside the stated
scope.

## Mandatory skill selection

Before every coding task, identify affected workspaces and technologies, read
this guide and applicable nested agent instructions, and discover the skills
under [.agents/skills](.agents/skills). Explicitly read **all** relevant skills
and their applicable references before implementation; IDE discovery is not a
substitute. Combine skills across boundaries and apply them throughout the task.

Baseline: TypeScript/TSX requires code-readability; React requires
react-development; measured React performance requires react-performance;
NestJS requires nestjs-development; TMDB or OMDb work requires tmdb-integration;
public contracts require api-contract-change; changes to request validation,
credentials, outgoing requests, CORS/headers, error exposure, dependencies, or
deployment configuration require security-review; test design or review
requires test-quality; verification requires verify-change.
For React work, perform the component ownership and folder review in
react-development before implementation. Use repository-local skill links below.
Before completion, review the full diff against
all selected skills, including conventions that require contextual judgment.

For repository-wide audits, enumerate and inspect every maintained source and
agent file, record exclusions and unresolved outcomes per file, and report exact
counts. Sampling cannot establish completion. Fix confirmed safe violations and
document justified exceptions before reporting PASS.

Mandatory instructions govern agent work. Machine checks enforce only the
syntactic subset documented in code-readability; logical grouping, safe import
boundaries, and behavior preservation remain mandatory review conventions.

## Agent infrastructure

Use `.agents/skills` for focused knowledge that is repeatedly useful for a
type of change, and `.agents/workflows` for repeatable execution sequences.
Keep those files short and refer back to this guide for commands and general
rules. Route work to the focused skill below; `verify-change` alone owns
verification selection.

| Work | Skill |
| --- | --- |
| Write, review, or improve TypeScript readability and maintainability | [.agents/skills/code-readability/SKILL.md](.agents/skills/code-readability/SKILL.md) |
| Design or review tests, flakes, and test removal | [.agents/skills/test-quality/SKILL.md](.agents/skills/test-quality/SKILL.md) |
| Implement or review security-sensitive changes | [.agents/skills/security-review/SKILL.md](.agents/skills/security-review/SKILL.md) |
| Select checks and verify a change | [.agents/skills/verify-change/SKILL.md](.agents/skills/verify-change/SKILL.md) |
| Change shared contracts or public API shapes | [.agents/skills/api-contract-change/SKILL.md](.agents/skills/api-contract-change/SKILL.md) |
| Change TMDB or OMDb requests, mapping, configuration, or failures | [.agents/skills/tmdb-integration/SKILL.md](.agents/skills/tmdb-integration/SKILL.md) |
| Implement React UI behavior and components | [.agents/skills/react-development/SKILL.md](.agents/skills/react-development/SKILL.md) |
| Diagnose or improve measured React performance | [.agents/skills/react-performance/SKILL.md](.agents/skills/react-performance/SKILL.md) |
| Implement general NestJS API behavior | [.agents/skills/nestjs-development/SKILL.md](.agents/skills/nestjs-development/SKILL.md) |
| Measure or change CI execution | [.agents/skills/ci-performance/SKILL.md](.agents/skills/ci-performance/SKILL.md) |

## Instruction ownership and completion

This guide and applicable nested guides are mandatory repository rules. Apply
explicit task requirements within that scope; optional references are diagnostic
aids, not new quality gates. Agents without native skill discovery must read the
linked Markdown files directly; vendor-specific settings are not interchangeable.

Use [dependency-update](.agents/workflows/dependency-update.md) for dependency work,
[feature-change](.agents/workflows/feature-change.md) for implementation,
[code-review](.agents/workflows/code-review.md) for review, and
[final-verification](.agents/workflows/final-verification.md) before delivery.
Execute related authorized steps autonomously; preserve unrelated working-tree
changes. Report scope, checks actually run, cache use, unresolved failures and
remaining risks. Never claim selected checks cover skipped workspaces.

Verification selection remains owned by verify-change. See
[agent engineering](docs/agent-engineering.md) for ownership and validation.
