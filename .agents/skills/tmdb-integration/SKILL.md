---
name: tmdb-integration
description: Use when changing the API's TMDB integration or the optional OMDb ratings adapter, including provider requests, configuration, response validation and mapping, timeouts, caching, failure handling and related tests.
---

# Change the TMDB integration

Use this skill for changes under `apps/api/src/integrations/tmdb` or behavior
that changes TMDB requests/mapping. The same provider-boundary rules apply to
the optional OMDb ratings adapter under `apps/api/src/integrations/omdb`.
Follow the repository rules in the root `AGENTS.md`.

- Keep TMDB access behind `MovieProvider` and the existing backend integration
  boundary. Do not add direct TMDB calls or credentials to frontend code.
- Preserve the mapper/domain boundary: external TMDB types stay in the
  integration, while API responses use `@movie-explorer/contracts`. Treat
  provider payloads as untrusted and handle missing or malformed fields in the
  mapper instead of leaking `undefined` or raw shapes to consumers.
- Keep configuration environment-based. Never expose, log, hardcode, or test
  with a real `TMDB_ACCESS_TOKEN` or `OMDB_API_KEY`. The OMDb adapter stays
  optional: absent configuration must degrade to an unavailable rating, not an
  error.
- Handle provider failures through the existing application error behavior;
  do not leak tokens, raw external errors, or unnecessary provider details.
  Preserve request timeouts, `Retry-After` propagation and cache bounds.
- Keep providers focused. The integration already separates transport,
  configuration, types, validation and `*.mapper.ts` modules; add new behavior
  to the owning module instead of growing a provider class.
- Update mapper/provider/config tests for request parameters, mapping, missing
  data, and failure paths. The API e2e suite uses a mocked provider and does
  not require TMDB credentials.

Use `security-review` when a change affects credentials, outgoing URLs or
error exposure.

## Inputs and completion

Inputs: provider request/response examples, integration configuration, mapper
contracts and existing failure-path tests; use no real credentials.

Complete when request/mapping and failure scenarios remain application-owned,
contract consumers agree and verify-change outcomes are reported.
