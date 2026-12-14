---
name: api-contract-change
description: Use when changing packages/contracts or a public Movie Explorer API shape; coordinate provider-neutral contracts, API implementation, frontend consumers, and relevant tests.
---

# Change an API contract safely

Use this skill when changing `packages/contracts` or a public movie API shape.
The repository boundaries and commands are defined in the root `AGENTS.md`.
Read `code-readability` when implementing or reviewing TypeScript readability.

- Inspect the contract, API DTO/controller/provider flow, frontend API client,
  and existing tests before editing.
- Keep shared types application-owned and provider-neutral. Do not copy TMDB
  response types into the public contract.
- Update the backend implementation and frontend consumers together. Preserve
  optionality, defaults, enums, nullability, pagination, query semantics, and
  error behavior unless the change explicitly requires otherwise; check them in
  both directions (what the API sends and what the frontend tolerates).
- Keep runtime DTO validation and Swagger documentation aligned with the
  contract type; a shared TypeScript type does not validate anything at runtime.
- The web and API deploy as separate artifacts. Prefer additive changes; make a
  breaking change explicit and confirm an older frontend can tolerate the new
  response, or ship both sides together.
- Add or update observable tests for both API mapping/behavior and affected
  frontend behavior. Run contracts typecheck plus both app checks; use broader
  verification for breaking or cross-workspace changes.

## Inputs and completion

Inputs: contract diff, API DTO/provider mapping, frontend consumers and contract
regressions.

Complete when provider-neutral types and both consumers agree, compatibility
is reviewed and verify-change outcomes cover the shared boundary.
