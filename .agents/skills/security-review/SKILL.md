---
name: security-review
description: Implement or review security-sensitive Movie Explorer changes, including request validation, provider credentials and outgoing requests, CORS and HTTP headers, error exposure, rendered external content, dependencies and deployment configuration.
---

# Security review

`AGENTS.md` sets the non-negotiable rules for secrets, provider boundaries and
validation. This skill describes how to apply and review them. Review-only work
reports findings and does not implement changes unless implementation is in
scope. Use it with the owning implementation skill.

## Trace the boundary

Trace untrusted data from its entry point to the sensitive operation it reaches,
and identify realistic prerequisites: the reachable route, required
configuration and what an anonymous caller controls. Movie Explorer has no
authentication; every API route is public.

- **Request input:** query, path and body values reach the API through DTO
  classes and the global `ValidationPipe` in `configure-http.ts`. Inspect the
  actual pipe options rather than assuming whitelisting. Bound pages, IDs,
  lists and free-text lengths; reject unsupported values with a 4xx instead of
  forwarding them to a provider.
- **Provider credentials and outgoing requests:** `TMDB_ACCESS_TOKEN` and
  `OMDB_API_KEY` stay server-side in configuration. Build provider URLs from
  configured origins and validated parameters only; never request a
  caller-supplied URL. Keep request timeouts, `Retry-After` handling and
  response-size or cache bounds intact.
- **Provider responses:** treat TMDB and OMDb payloads as untrusted. Validate and
  map them inside the integration; never pass raw provider objects or error
  bodies to clients.
- **Errors and logging:** return stable, minimal errors through the existing
  exception filter. Do not expose stack traces, provider URLs with credentials,
  tokens or internal identifiers. Never log secrets or authorization headers.
- **Browser boundary:** the frontend calls only the application API through
  `apiUtils.ts` using `VITE_*` configuration, which is public at build time;
  never place secrets there. Render provider text as React text, not HTML. Give
  external links opened in a new tab `rel="noopener noreferrer"`, and build
  outbound URLs (trailers, IMDb, provider pages) from allowlisted hosts.
- **HTTP surface:** preserve exact-origin CORS configuration, the security
  headers set in `configure-http.ts` and Swagger being disabled by default in
  production. Do not widen origins to wildcards.
- **Resource use:** an anonymous caller can trigger provider requests. Preserve
  debounce, caching, pagination bounds and timeouts that limit amplification and
  provider quota exhaustion.
- **Dependencies and infrastructure:** follow the
  [dependency workflow](../../workflows/dependency-update.md); inspect exact
  versions, install scripts and transitive impact. Keep secrets out of
  `infrastructure/aws` templates and preserve least-privilege permissions and
  the CodeQL and dependency-audit workflows.

## Findings and verification

For each finding give the exact location, evidence, impact, prerequisites and the
smallest corrective direction. Distinguish confirmed defects from hypotheses,
deployment-dependent risks and preferences; a static observation is not an
exploit. Give security-sensitive fixes a focused regression test at the boundary
that failed, covering the rejected case as well as the accepted one; API input
rules belong in the e2e suite when the HTTP pipeline enforces them. Use
[verify-change](../verify-change/SKILL.md) for check selection and report
deployment-specific controls that remain unverified.
