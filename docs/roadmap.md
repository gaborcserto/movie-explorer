# Roadmap and project status

This page records what is implemented, what is limited, what is known to be wrong, and
what is planned. It does not set dates. Release readiness is stated separately below.

## Milestones

| ID  | Task                                               | Status    |
| --- | -------------------------------------------------- | --------- |
| 01  | Navigation, Settings & UI Refinements              | Completed |
| 02  | Advanced Filters, Sorting & Preference Integration | Completed |
| 03  | Documentation & Project Organization               | Completed |
| 04  | Existing Recommendation Systems Improvements       | Completed |
| 05  | AI-powered Movie & TV Recommendations              | Planned   |
| 06  | Architecture & Code Quality Review                 | Planned   |
| 07  | Test Quality Review                                | Planned   |
| 08  | Security, Accessibility & Performance Review       | Planned   |
| 09  | Production Readiness & AWS Deployment              | Planned   |
| 10  | v1.0 Release                                       | Planned   |
| 11  | Language-dependent Movie & Series News             | Completed |

### Completed work

- **01, navigation and UI.** Navigation drawer with Hide watched, header controls for
  language and streaming region, responsive layouts, and loading, empty, and error states.
- **02, filters and preferences.** Advanced Filters and sorting for movies and series,
  URL-synchronized state, streaming provider and availability filters, and My Services.
  See [filters and sorting](filters-and-sorting.md) and [streaming](streaming.md).
- **Discovery and details.** Search with suggestions, person and series pages, cast and
  crew, media galleries, videos, and IMDb ratings through OMDb when configured.
- **Library.** Favorites, Watched, and Watchlist, with schema migrations and backups.
  See [library](library.md).
- **Recommendations.** Home pools, Favorites-based personalization, title Similar and
  Recommendations rows, and movie collections. See [recommendations](recommendations.md).
- **HOME-01, Recently Viewed.** The homepage shows up to 20 recently opened Movies, Series,
  and Persons after Latest News, stored in this browser's `localStorage` only.
  Entries are recorded when a detail page loads successfully. The section is hidden when
  the history is empty. Arrows appear only when the cards overflow the row. The history does
  not sync across browsers or tabs, and it is not available without browser storage.
  Verification covers unit and integration tests and a browser check with seeded storage; the
  live API path was not exercised in this environment.
- **NEWS-01–07, Movie & Series News.** Adapted the Weather App RSS boundary, verified six
  selected live feeds across English and Hungarian, added the News API and language-isolated
  cache, shared cards, homepage and `/news` layouts, the global preference, and localized
  navigation. RSS access is verified, but publisher syndication and image reuse terms remain
  unconfirmed. Current checks and responsive screenshot paths are reported with this change.
- **Localization.** English and Hungarian UI strings, and TMDB content requested in the
  selected language.
- **AWS repository foundation.** CDK stack, Lambda packaging, edge functions, and a
  manual release workflow. This is code in the repository, not a verified deployment.

## Current limitations

- Guest-only state. The Library and preferences are per browser, with no accounts or sync.
- Streaming availability is TMDB's data. There are no arrival dates and no cross-provider search.
- Filters: no age certification, country of origin, or original language filters.
- Text search supports a smaller filter set. Series runtime filters use TMDB episode runtime.
- Recommendations are built from TMDB Similar, Recommendations, and popular or top-rated pools.
- Accessibility work is partial: a skip link and focused axe-core checks are in place, but
  full route/state, screen-reader, zoom, forced-colors, and device acceptance remain open.
- The web app has one light theme.

## Known issues

These are findings from code and documentation review. Some predate the News feature.

| Area                          | Finding                                                                                                                                                                                    | Reference                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Streaming region              | Discover provider endpoints default to `HU`. Other endpoints default to `US` through the request middleware. Clients should always send an explicit region.                                | [streaming](streaming.md#note-on-region-defaults)     |
| Recommendations documentation | The Swagger description documents a `404` when favorite seeds fail and no fallback exists. The service rethrows the underlying upstream error, so that `404` is not produced by this path. | [recommendations](recommendations.md#response-fields) |
| Environment semantics         | `TMDB_LANGUAGE` and `TMDB_REGION` apply only when no request context exists, so they rarely affect responses.                                                                              | [development](development.md#environment-variables)   |
| Content Security Policy       | Report-only, with `style-src 'unsafe-inline'`.                                                                                                                                             | [security](security.md#known-gaps)                    |
| Secrets in Lambda             | TMDB and OMDb secrets are resolved into the Lambda environment.                                                                                                                            | [security](security.md#known-gaps)                    |
| Web test timing under load    | Async UI tests use the default one-second `findBy` and five-second test budgets. When several full web suites run at once, some time out. One header-search identity failure was seen once during a gate run and was not reproduced in later runs. | [testing](testing.md) |
| Rate limiting                 | No application-level limiter and no WAF.                                                                                                                                                   | [security](security.md#rate-limiting-and-abuse)       |
| Accessibility                 | Partial audit; WAVE, NVDA, full browser-state, zoom, and assistive-technology checks remain open.                                                                                            | [Accessibility audit](accessibility.md)               |

## Planned work

- **04, recommendations.** Cross-media Favorites seeding, a deterministic ranking benchmark,
  bounded TTL caching with stale fallback and revalidation, incremental Library updates, and
  verified live performance, and a browser request lifecycle with shared feed and catalog requests
  under Strict Mode. See [recommendations](recommendations.md) and [UI](ui.md#request-lifecycle)
  for the final decisions, limits, and verification scope.
- **05, AI-powered recommendations.** Requirements will be defined separately.
- **06, architecture and code quality.** Review boundaries, size, and complexity.
- **07, test quality.** Review test value, duplication, and flakiness.
- **08, security, accessibility, and performance.** Address the known issues above
  and measure performance where evidence supports it.
- **09, production readiness and AWS.** Confirm the deployment environment, run the
  release workflow in an authorized account, and verify the public smoke check.
- **10, v1.0 release.** Set after the earlier milestones are complete.

Account sign-in and per-user storage are not in the milestone table. Their scope is
undefined, and they would need their own design and authorization review before work starts.

## Release readiness

- The repository is not v1.0. No release has been tagged.
- Production readiness is not claimed. Live AWS deployment is not verified by this document.
- Quality gates (lint, typecheck, tests, coverage, build, and API e2e) are defined in CI.
  Their current results are reported by the CI system for each change, not by this page.
- Before release, the known issues above need an owner, and the deployment needs a
  verified environment and public smoke check.
