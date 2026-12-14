---
name: code-readability
description: Required when writing, modifying or reviewing TypeScript, TSX, Node.js tooling or SCSS in Movie Explorer. Covers responsibility and size review, simplification, type and async boundaries, file organization and behavior-preserving logical grouping; not permission for unrelated refactoring.
---

# Code readability and maintainability

Apply these conventions while implementing, not as a later cleanup pass. The
root `AGENTS.md`, configured formatters and linters take precedence. Language
examples live in the references; this entry point states the rules once.

## Choose the mode

- **Implementation (default):** apply the conventions to task-owned code and
  review complete modified files and their direct callers, not only diff hunks.
- **Readability review:** report issues with small before/after excerpts and
  reasons. Do not modify source files; write reports only when asked.
- **Readability formatting:** an explicit format request authorizes that scope.
  Change whitespace and grouping only; extraction or renaming is implementation.

## Required safeguards

- Read applicable instructions, Git status, staged and unstaged diffs, nearby
  code, formatter/linter configuration, hooks and CI before editing. Preserve
  unrelated changes; do not stage, commit, push or install dependencies unasked.
- Preserve behavior, public APIs, import bindings and evaluation order,
  side-effect and stylesheet imports, decorators, React hook order, JSX text,
  CSS cascade and test intent.
- Reject refactoring disguised as formatting: no unrelated renaming,
  extraction, architecture changes, abstractions, dependencies, memoization,
  altered conditions or async sequencing, and no weakened tests. Report useful
  refactors separately.
- Exclude generated output, vendor code, caches, dependencies, snapshots and
  lockfiles unless the task targets them.

## Design and responsibility

Apply SOLID, DRY, KISS and YAGNI as described in `AGENTS.md`; these checks make
them operational.

- Give each function, hook, component, service and provider one recognizable
  responsibility at a consistent level of abstraction. Keep orchestration
  visible and move detailed validation, mapping, HTTP and presentation work to
  the layer that owns it.
- Extract when the result names a meaningful operation, removes real
  duplication, creates a useful ownership or test boundary, or isolates an
  external dependency. Keep small one-use logic inline when that is clearer.
- Avoid forwarding wrappers, pass-through services, helpers that rename one
  call, generic `utils` dumping grounds, factories or tokens without a real
  substitution need, barrels added only to shorten paths, speculative hooks,
  duplicated types or validation, needless `try/catch`, dead code and
  comments that narrate obvious code.
- Prefer the platform, React, NestJS and existing project utilities over custom
  code or new dependencies when they meet the requirement.

### Review signals

Size and complexity signals prompt a contextual responsibility review of new or
materially changed code. They are not limits, targets or reasons to split by
themselves, and no automated gate enforces them.

| Construct | Prompts review |
| --- | --- |
| Production or tooling module | about 300 lines: reassess; above 500: required review |
| Test file | above 500 lines: review cohesion; above 1,000: justify or plan a split |
| Function, hook, component or method body | above about 50 lines |
| Control-flow nesting | deeper than 3 levels |
| Positional parameters | more than 4 |
| Nested callbacks | deeper than 3 levels |

When a signal applies, identify the construct, its responsibilities,
dependencies and control flow. Correct confirmed problems the task introduced
or materially worsened; record why a cohesive construct stays as it is. Do not
split solely for a number, move complexity into poorly named helpers, add
forwarding layers or compress readable code.

Some existing modules and suites already exceed these signals. Before adding to
one, check whether the new responsibility belongs in a focused sibling module.
Restructure existing oversized code only when the task asks for it; record
unrelated debt separately instead of silently expanding scope.

## Simplify before adding structure

- Return directly when an intermediate value adds nothing; keep a named value
  for domain meaning, narrowing, reuse or a clearer decision.
- Reuse an existing operation whose contract fits instead of duplicating its
  logic. Prefer guard clauses over deep nesting, while keeping cleanup intact.
- Choose `switch`, `map`/`filter`/`find`/`some`/`every`, `flatMap`, `?.`,
  `??` or a plain loop by which one states the operation most clearly.
  Preserve early exits, mutation, side-effect order and falsy-versus-nullish
  semantics.
- Prefer `if`/`else` to nested ternaries with multiple concerns; a short direct
  ternary is fine.

## Types, async and errors

- Let local inference work; annotate public APIs, module boundaries and unclear
  callbacks. Avoid `any`, unjustified assertions and non-null assertions; use
  `unknown`, narrowing, discriminated unions or a narrower generic.
- TypeScript types are not runtime validation. Validate untrusted input at its
  boundary (DTOs, provider responses, URL parameters) and trust it afterwards.
- Check installed package versions and declarations before using an API;
  investigate deprecation diagnostics instead of suppressing them.
- Await or return every promise deliberately. Run work concurrently only when it
  is independent and the failure/cancellation behavior is acceptable. Do not
  wrap an existing promise in `new Promise`; keep `return await` where a local
  `catch` or `finally` must observe completion.
- Handle errors where they can be recovered, given context or translated into
  the established contract. Preserve causes; never return success-shaped
  defaults for failures. Own cancellation and cleanup for timers, listeners and
  requests.

## Organization and imports

Organize by responsibility and ownership; see
[File organization](references/file-organization.md). Movie Explorer uses
camelCase component and hook directories (`components/card/`,
`hooks/useDetailPage/`) with an `index.ts` public entry point for reusable
components and shared hooks. Keep component-specific hooks, styles, tests and
small private helpers with their owner.

Keep external and workspace-package imports in one block, then relative imports
after exactly one blank line. Use relative imports inside a feature and the
owning directory's `index.ts` across features. Do not import through your own
entry point, reorder effectful imports, change `import type` forms by
inspection or add an import sorter.

## Logical grouping

Use exactly one blank line between distinct logical phases and keep tightly
related statements together. Do not insert blank lines mechanically.

- Put one blank line before a function-valued declaration (arrow, function
  expression, `useCallback`, identifiable function-producing `useMemo`) when
  another statement precedes it, and between independent functions and class
  methods.
- Separate a completed declaration group from a following `if`, `try`, `for`,
  `while` or `switch` that begins the next operation.
- Put one blank line before a `return` that follows a separate operation or a
  completed block; a `return` that is first in its block needs none.
- Separate guards, setup, requests, mapping, error handling and the result
  when they are different phases. Keep `else`, `catch` and `finally` attached.
- In components and hooks, group router/context hooks, state and refs, derived
  values, handlers and effects, and leave one blank line before the final JSX
  return. Never reorder hooks to fit an outline.
- In tests, group by scenario phase (setup, interaction, assertions) without a
  rigid Arrange/Act/Assert shape.

Prefer named `handle`-prefixed handlers over multi-statement inline JSX
handlers; short argument-forwarding wrappers may stay inline. Prefer explicit
braces for `if`, `else` and loop bodies, and always brace multiline conditions
and both `if`/`else` branches; add braces to existing code only when plainly
behavior-preserving.

Read only the relevant references:

- [TypeScript and React](references/typescript-react.md): grouping examples,
  language constructs, simplification, hooks, JSX and Node.js tooling.
- [File organization](references/file-organization.md): component ownership,
  entry points, imports and safe moves.
- [Backend](references/backend.md): NestJS classes, DTOs and integrations.
- [Styles](references/styles.md): SCSS selectors, declarations and states.
- [Testing](references/testing.md): test layout, fixtures and assertions.

## Tool boundaries and enforcement

1. **Formatter:** Oxfmt owns indentation, quotes, punctuation and wrapping. Do
   not fight it with manual alignment, ignore comments or blank JSX lines.
2. **Linters:** Oxlint, ESLint and Stylelint own enforced rules, including the
   existing `padding-line-between-statements` configuration. Do not disable
   rules for a visual preference.
3. **Readability check:** `scripts/readability.cjs` (run by root and workspace
   lint) parses TypeScript to check comment-free, multiline boundaries before
   function-valued variables (including `useCallback` and identifiable
   function-producing `useMemo`), named functions, class methods, returns,
   declaration-to-control-flow transitions and import category boundaries in
   tracked and nonignored new source. Overload signatures stay grouped. It never
   reorders code; `--write` changes whitespace only.
4. **Judgment:** responsibility boundaries, review signals, independent
   declaration groups, test phases, comment-bearing or same-line boundaries and
   bracing safety need review. Green checks do not prove semantic grouping.

Format only selected files with the existing tool, inspect the result and
confirm a second pass is stable when adopting a new pattern.
[verify-change](../verify-change/SKILL.md) owns check selection.

## Completion

Complete when the scoped diff preserves behavior, review signals that apply to
changed code are resolved or justified, grouping is consistent and formatting
is stable. Test value belongs to [test-quality](../test-quality/SKILL.md);
security review to [security-review](../security-review/SKILL.md).
