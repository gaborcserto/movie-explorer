---
name: react-development
description: Use for React UI and behavior changes in apps/web, including components, state, routing, accessibility, and reusable hooks; excludes API contract and performance-only work.
---

# React development

Use this skill for user-facing React behavior in `apps/web`. Follow the
frontend boundaries and conventions in the root `AGENTS.md`; use
`api-contract-change` for public API or shared contract changes and
`react-performance` when the task is specifically about measured rendering or
runtime performance. Read `code-readability` as well when implementing or
reviewing TypeScript/React readability changes.

- Before implementation, review component ownership and folder structure. For
  every new component, identify page-specific versus reusable ownership, check
  for an existing equivalent, decide whether a dedicated directory clarifies its
  responsibility, assign hooks/styles/tests to their owner, and decide its
  public entry point. Apply the canonical organization rules in
  [code-readability](../code-readability/SKILL.md) and its
  [file organization reference](../code-readability/references/file-organization.md).
  Apply these decisions to new and modified code; small feature tasks do not
  require unrelated migrations.
- Inspect nearby components, hooks, route state, API utilities, and tests
  before changing structure. Preserve URL-backed search, filters, sorting,
  pagination, and selected-resource behavior.
- Prefer existing hooks and utilities. Add a custom hook only when it
  encapsulates meaningful reusable behavior; keep component-specific logic
  close to its component.
- Avoid unnecessary effects, duplicate state, and abstractions. Keep hook
  dependencies accurate, clean up subscriptions and timers, prevent stale
  closures, and cancel or ignore obsolete asynchronous work where needed.
- Follow current React 19 and TypeScript conventions. Derive values during
  render instead of mirroring props or URL state with effects; use effects only
  to synchronize with external systems.
- Keep components focused: when a component mixes data loading, URL state,
  layout and several interactive regions, apply the code-readability review
  signals and extract along a real responsibility boundary, not to hit a size.
- Review accessibility for every UI change: semantic elements and native
  controls before ARIA, one logical `h1` and ordered headings, accessible names
  for icon-only controls, decorative images hidden and meaningful `alt` text,
  labels and errors associated with inputs, loading and result changes
  announced once without stealing focus, visible focus, and no information by
  color alone. Dialogs and the lightbox move focus in, trap it while modal,
  close on Escape and return focus to the invoker. Respect
  `prefers-reduced-motion`.
- Colour and hero overlay decisions are recorded in the "Colour conventions" section of
  `docs/ui.md`. Read it before changing any accent, text colour, or hero overlay. Use
  the primary accent for fills and the secondary accent for text and icons, and do not
  revert an approved treatment without an approved decision.
- Add or update focused observable tests when behavior changes. Ask
  `verify-change` to select checks using the repository commands in
  `AGENTS.md`.

For custom-hook design ideas, see the educational
[WebDevSimplified useful-custom-react-hooks repository](https://github.com/WebDevSimplified/useful-custom-react-hooks).
Use it to consider the shape and boundaries of reusable behavior; write
project-specific code and do not copy its implementation. Consult React's
[custom Hooks guide](https://react.dev/learn/reusing-logic-with-custom-hooks)
and [Rules of Hooks](https://react.dev/reference/rules/rules-of-hooks) for
current guidance. For project-specific component, state, effect, and
accessibility examples, load [the React UI design reference](references/react-ui-design.md).

## Inputs and completion

Inputs: UI behavior, route state, ownership review, existing components and
interaction tests.

Complete when ownership, keyboard interaction, URL state and async cleanup
are reviewed and verify-change outcomes cover affected consumers. Report which
accessibility states were checked automatically (role, name and focus
assertions) and which need manual keyboard, zoom or screen-reader checks;
automated results do not establish WCAG conformance.
