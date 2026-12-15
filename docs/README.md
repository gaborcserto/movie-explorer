# Movie Explorer documentation

These documents are the maintained technical reference for Movie Explorer. The
[root README](../README.md) covers the project overview and quick start. The
[web app](../apps/web/README.md) and [API](../apps/api/README.md) READMEs cover
workspace-level details.

Internal audits, account setup, planning notes, and temporary research stay in the
git-ignored `.notes/` folder. Nothing here depends on those files.

| Document                                      | Covers                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| [Architecture](architecture.md)               | Repository layout, boundaries, request flow, web routes, API resource map      |
| [Development](development.md)                 | Setup, environment variables, commands, troubleshooting                        |
| [Testing](testing.md)                         | Test suites, CI lanes, hooks, and verification entry points                    |
| [TMDB integration](tmdb-integration.md)       | TMDB and OMDb configuration, request behavior, caches, failure mapping         |
| [Filters and sorting](filters-and-sorting.md) | Advanced Filters, sort fields, URL state, movie and series differences, limits |
| [Streaming](streaming.md)                     | Regional availability, streaming discovery, My Services                        |
| [Library and preferences](library.md)         | Favorites, Watched, Watchlist, storage schema, language and region preferences |
| [Recommendations](recommendations.md)         | Home recommendations, personalization, title Similar rows, movie collections   |
| [UI](ui.md)                                   | Frontend organization, shared components, localization, accessibility status   |
| [Deployment](deployment.md)                   | Build outputs, production configuration, AWS stack, release workflow           |
| [Security](security.md)                       | Trust boundaries, credentials, validation, headers, privacy, known gaps        |
| [Roadmap](roadmap.md)                         | Milestones, limitations, known issues, planned work, release readiness         |
| [Agent engineering](agent-engineering.md)     | `AGENTS.md`, skills, workflows, changed-file verification                      |
