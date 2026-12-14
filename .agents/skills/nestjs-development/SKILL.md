---
name: nestjs-development
description: Use for NestJS API changes in apps/api, including controllers, providers, modules, DTO validation, dependency injection, and error handling; excludes shared contract and TMDB-specific work.
---

# NestJS development

Use for general API implementation work in `apps/api`. Route public contract
changes to `api-contract-change` and provider request or mapping changes
(TMDB or OMDb) to `tmdb-integration`. Follow the backend boundaries and
commands in the root `AGENTS.md`. Read `code-readability` when implementing or
reviewing TypeScript/NestJS readability.

- Inspect the existing module, controller, service/provider flow, DTOs,
  configuration, and neighboring tests before editing.
- Keep controllers focused on HTTP concerns and delegate application behavior
  to providers or services through Nest dependency injection. Register
  dependencies in the appropriate module and preserve established boundaries.
- Validate request DTOs at the boundary, keep response types application-owned,
  and preserve useful error behavior without exposing secrets or internal
  details to clients. Keep Swagger decorators aligned with DTOs and actual
  responses; generated documentation does not prove runtime behavior.
- Use each Nest mechanism for its job: pipes for input conversion and
  validation, guards for access decisions, interceptors for cross-cutting
  request/response behavior and exception filters for deliberate error
  translation. Keep domain decisions in services or providers.
- Inject concrete classes when no substitution is needed; use an injection
  token only for a real boundary such as `MOVIE_PROVIDER`. A growing
  constructor dependency list or a service that both orchestrates and maps
  provider data is a responsibility-review signal.
- Validate required configuration at startup where practical. Give timers,
  caches, retries and in-flight work an explicit owner, bounds and shutdown
  behavior; do not add polling, startup requests or retries without a need.
- Add or update focused Jest tests for observable API behavior and relevant
  failure paths. Exercise validation and error mapping through the e2e HTTP
  pipeline; decorator inspection alone does not prove runtime behavior. Use
  `security-review` for security-sensitive changes and `verify-change` to
  select checks from the actual scripts in `AGENTS.md`.

The optional [NestJS Doctor](https://github.com/RoloBits/nestjs-doctor) can be
considered as a diagnostic aid when investigating structural issues. Treat
its findings as suggestions to review against this repository's conventions;
it is not a required check. Do not install or initialize it as part of routine
development.

Refer to the official NestJS guides for [controllers](https://docs.nestjs.com/controllers),
[providers](https://docs.nestjs.com/providers), [modules](https://docs.nestjs.com/modules),
and [validation](https://docs.nestjs.com/techniques/validation).
For project-specific module, DTO, and error-handling examples, load [the NestJS API design reference](references/nestjs-api-design.md).

## Inputs and completion

Inputs: affected module graph, DTO validation, service/provider behavior and
Jest failure/success scenarios.

Complete when DI registration and HTTP error behavior are verified, focused
regressions pass and verify-change outcomes are reported.
