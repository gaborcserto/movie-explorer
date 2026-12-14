# File and component organization

Organize files around responsibilities and ownership. A directory should
represent one UI or API responsibility, or a small group of closely related
ones, not whatever happens to be nearby. These are Movie Explorer conventions
for its React/Vite frontend and NestJS API, not framework requirements.

## Component and hook directories

Put each new reusable component in its own camelCase directory with an
`index.ts` public entry point that exports the component and consumer-facing
types. Colocate its styles, tests, private hooks and small helpers:

```text
components/
  animatedSelect/
    index.ts
    animatedSelect.tsx
    animatedSelect.scss
    animatedSelect.test.tsx
```

Prefer a dedicated directory for independently meaningful components,
including page-specific ones; trivial private JSX helpers may stay with their
parent. Keep a component-specific hook beside its component or in the owning
feature's `hooks/` directory (for example `components/lightbox/hooks/`). Put a
hook under `src/hooks/<useName>/` with an `index.ts` only when independent
features already consume it; anticipated reuse is not enough. Avoid one-file
wrapper directories that only repeat a name, and deep nesting.

Use feature subdirectories when several files form a cohesive responsibility
(such as `details/credits` or `details/media`). Keep the feature root focused on
composition and orchestration, and review it when unrelated responsibilities
accumulate.

Extract a support module by responsibility, not by file type: substantial or
shared types, meaningful constants and mappings, cohesive pure transformations
that are independently testable, or stateful behavior that clarifies a
component. Trivial literals and small private types stay inline.

A unified wrapper over distinct components can simplify a consumer API when it
has a small discriminated prop union and delegates to existing
implementations. Skip it when consumers still need the separate components or
the adapter adds more branching than it removes.

## Imports and public entry points

- Use relative imports inside a component or feature directory.
- Across features, import the owning directory's `index.ts` rather than its
  implementation files or private hooks.
- An implementation must not import through its own entry point or an
  ancestor that re-exports it; that creates cycles.
- Add an `index.ts` when it defines a real consumed interface, not to shorten
  paths. Avoid wildcard re-exports, barrels above component directories and
  re-export chains.

## Shared and feature ownership

Keep tightly coupled components with their owning feature. A component becomes
a shared candidate when it has an independent responsibility or consumers in
separate features; a generic-sounding name does not establish shared ownership.
Check imports, styles, tests and runtime dependencies before moving it.

Keep stylesheets with their owning feature when selectors are independently
owned. Preserve shared stylesheet order and cascade when a feature shares a
stylesheet with its parent.

For the API, follow NestJS module boundaries: keep a feature's controller,
service, DTOs and tests together, provider-specific code under
`src/integrations/<provider>`, and shared code shared only when ownership and use
are genuine. Frontend directory guidance does not dictate backend structure.

## Review signals for folders

Review folders that hold several independent components, unrelated utilities,
unclear public/private boundaries, distant tests, unclear hook ownership,
duplicate implementations or many cross-folder imports. Do not set file-count
limits or split cohesive responsibilities merely to reduce counts.

## Safe reorganization

Separate directory moves from behavioral refactoring. Inspect all imports,
exports, tests, styles and side-effect ordering before moving files. Update
consumers without changing public APIs, logic, CSS selectors or execution
order. Run focused tests and inspect rename-aware diffs after each cohesive
move; [verify-change](../../verify-change/SKILL.md) lists the structural-move
checks. Apply these rules to new and modified code; small feature tasks do not
require unrelated migrations. If ownership is unclear or a move implies
behavioral redesign, recommend it as a separate task.
