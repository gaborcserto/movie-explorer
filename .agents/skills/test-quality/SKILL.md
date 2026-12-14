---
name: test-quality
description: Decide whether and what to test, design or review meaningful Vitest and Jest tests, investigate flakes, and evaluate test consolidation or removal with evidence; excludes visual test formatting and check selection.
---

# Test quality

Inputs: changed behavior, risk boundaries, existing tests, runner configuration,
fixtures, failure logs and any proposed replacement coverage.

## Decide what deserves a test

A test must protect meaningful behavior, a contract or a realistic regression.
Not every change needs a new test; extend an existing case when it already
exercises the path. Bug fixes normally get a regression test that fails for the
original defect. Test count and coverage percentage are not quality targets.

Prioritize business rules and non-trivial calculations, request validation and
normalization, TMDB/OMDb mapping and failure translation, shared contracts,
URL-backed search/filter/pagination state, accessibility-relevant interaction,
async lifecycle (debounce, cancellation, stale responses), error recovery and
realistic boundary values.

Unless a requirement or regression justifies it, do not write tests that only
check trivial wrappers, static constants or markup, framework or library
behavior, private implementation details, that something was created, mock
calls that are not the boundary contract, or every equivalent input.

## Design

1. State the regression each test prevents. Prefer observable outcomes and
   public contracts over private calls, type guarantees or copied algorithms.
   Use unit tests for isolated decisions, integration tests for collaborating
   boundaries and the API e2e suite for assembled HTTP behavior. Different
   levels can protect different failure modes; similar names do not establish
   duplication.
2. Name tests for the condition and observable outcome. Keep one independently
   diagnosable behavior or cohesive journey per test; do not merge unrelated
   areas to reuse setup. Keep scenario inputs and expected values visible and
   independent of the subject's algorithm.
3. In React Testing Library, query by role, name and label, scope lookups to the
   relevant dialog or region, and use `user-event` for interaction. Assert
   accessible state and focus where they are part of the behavior.
4. Await interactions and completion signals. Use controlled deferred promises
   for races and fake timers for expiry, debounce and retry. Advance the
   relevant boundary explicitly, flush pending work (`act` or the runner) and
   restore real timers and mocks after each scenario, including on failure. Avoid
   arbitrary sleeps; poll observable state when no event signal exists.
5. Keep mocks at owned boundaries (the API client, `MovieProvider`, HTTP) and
   model errors and response shapes faithfully. A call assertion is useful when
   the call, its count or its absence is the contract. Keep fixtures small and
   representative; isolate state, clocks, randomness, environment and network.
   Parameterize genuinely equivalent cases with readable labels.
6. Interpret coverage as missing-path evidence, not proof of value. Preserve
   configured gates.

## Runners

- `apps/web` uses Vitest with React Testing Library (`*.test.ts(x)`).
  `vi.restoreAllMocks()` restores `vi.spyOn` but does not reset standalone
  `vi.fn()` mocks; reset or recreate them, undo `vi.stubGlobal`, and call
  `vi.useRealTimers()` in teardown. `vi.mock` is hoisted above imports.
- `apps/api` uses Jest (`*.spec.ts`) for units and `test/*.e2e-spec.ts` for the
  mocked-provider NestJS e2e suite. Exercise validation and error mapping
  through the real HTTP pipeline there; direct method calls cannot prove pipe
  or filter behavior.
- Inspect the owning workspace's configuration and setup files before relying
  on globals or mocks.

## Suite size and organization

Use size to prioritize review, not as a limit: around 100 lines in one test
callback, review setup noise and diagnostics; above about 500 lines per file,
review cohesion; above about 1,000, document why the suite stays cohesive or
split it by responsibility in a task that asks for it. Several existing page
suites are already large; add new scenarios to the group that owns the
behavior and avoid growing a catch-all suite further.

Extract a local helper only for a meaningful repeated operation that leaves the
action and expected result visible. Do not hide a whole workflow behind a
helper named for what the test is supposed to prove.

## Review, consolidation and removal

Classify each in-scope test as keep, simplify, consolidate or remove.

- **Simplify** setup, mocks or assertions that exceed the protected behavior.
- **Consolidate** cases that protect the same guarantee into fewer cases that
  keep every boundary.
- **Remove** a test only when it is redundant, obsolete, trivial or coupled to
  implementation details.

Before consolidation or removal, record the removed scenario, the surviving
test, the equivalent failure mode and evidence that the survivor would fail for
that regression. Preserve validation, API contract, error handling, timing,
cancellation, cleanup and async lifecycle protection. Never target a lower test
count, skip tests, exclude files or lower thresholds to make checks pass.

## Flakes

Reproduce with recorded seed, load, runner, order and logs. Distinguish product
races from harness races; retries or longer timeouts are not fixes. Shared
suite setup is safe only when mutable state is reset and teardown is reliable.
Do not run competing coverage jobs into the same output directory.

## Completion

Focused tests protect the stated behavior, teardown is deterministic, and
proposed deletions have a replacement ledger. Report unresolved flakes and checks
not run. [verify-change](../verify-change/SKILL.md) selects checks; presentation
belongs to the code-readability [testing reference](../code-readability/references/testing.md).

## Reference lesson

[Upstream PR #22557](https://github.com/pingdotgg/t3code/pull/22557) demonstrates
reviewing low-signal tests and cleaning orphan fixtures. Its review restored
security timing coverage. Adopt evidence-based selection, not its deletion quota
or a blanket rejection of timers. No Movie Explorer test removal is authorized
merely by applying this skill.
