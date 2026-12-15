# UI architecture

The web app is a React 19 single-page application built with Vite, React Router,
and SCSS. This document describes how the frontend is organized, which shared UI
pieces exist, and the current accessibility and localization status. Follow the
[react-development skill](../.agents/skills/react-development/SKILL.md) for component
work and the [react-performance skill](../.agents/skills/react-performance/SKILL.md)
for measured performance issues.

## Organization

| Folder                    | Responsibility                                                                |
| ------------------------- | ----------------------------------------------------------------------------- |
| `src/App.tsx`             | Route table, layout shell, lazy-loaded detail pages                           |
| `src/layouts`             | Site layout pieces: header, footer, loading, and error layouts                |
| `src/pages`               | Route pages and their page-specific components                                |
| `src/components`          | Shared UI, grouped by feature (filters, lists, details, lightbox, and others) |
| `src/features`            | Domain state and logic: `library`, `preferences`, `streaming`                 |
| `src/hooks`               | Shared hooks                                                                  |
| `src/util`                | API client, response validation, and shared data helpers                      |
| `src/i18n`, `src/locales` | Localization setup, `en.json`, and `hu.json`                                  |
| `src/seo`                 | Metadata helpers for route titles and descriptions                            |

Each component folder usually contains the component, its SCSS file, an `index.ts`
export, and co-located tests.

## Shared components

| Component                                                 | Purpose                                                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `card`                                                    | Movie, series, and person cards                                                                     |
| `filter`                                                  | Filters & Sort panel and its controls (genre, year, rating, runtime, providers, availability, sort) |
| `list`                                                    | Browse and search results: grouped, unified, people, and search result lists                        |
| `details`                                                 | Detail page sections: credits, media, metadata, ratings, watch providers, detail recovery           |
| `lightbox`                                                | Photo and video viewer with zoom and gestures                                                       |
| `recommendationRow`                                       | Horizontal recommendation rows used on the homepage and detail pages                                |
| `navigation`, `drawer`                                    | Navigation and the navigation drawer, which includes Hide watched                                   |
| `search`                                                  | Header search with suggestions                                                                      |
| `rangeControl`, `animatedSelect`, `tooltip`, `disclosure` | Shared form and interaction controls                                                                |
| `skeleton`, `errorBoundary`, `errorPresentation`          | Loading and error presentation                                                                      |

## Styling

- Styles are SCSS files next to each component, with global styles in `App.scss`.
- `scss-reset` provides the base reset.
- Stylelint checks the SCSS files.
- The UI has one light theme. It does not respond to `prefers-color-scheme`.
- Motion-sensitive styles use `prefers-reduced-motion` media queries.

## Localization

- Supported UI languages are English (`en-US`, default) and Hungarian (`hu-HU`).
- `en.json` and `hu.json` contain the same number of translation keys.
- The language preference drives the UI strings, the `lang` attribute of the document,
  and the `language` parameter of API requests. See [library](library.md#preferences).
- No browser language detection is used. A first visit starts in English.
- Titles, overviews, and genres come from TMDB in the selected language, where TMDB
  provides them. Some text can therefore remain in English.

## Routing and metadata

- Page titles and descriptions update from loaded application data.
- Canonical URLs and the sitemap use `VITE_SITE_URL`. Without it, the build is `noindex`.
- Search and library pages, season pages, and episode pages are marked `noindex` by the
  edge function in production. See [deployment](deployment.md).

## Accessibility

### Implemented

| Area              | Implementation                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| Native controls   | Buttons, links, and form controls are used where they fit                                                          |
| Dialogs           | The navigation drawer and the photo and video lightboxes use dialog semantics. The lightboxes close on Escape.     |
| Focus             | Focus moves into dialogs and panels when they open                                                                 |
| Live updates      | `aria-live` regions announce loading and result changes in several components                                      |
| Tabs              | Discover tabs support arrow keys, Home, and End. Recommendation tabs support arrow keys and Home.                  |
| Disclosure state  | The filter trigger exposes `aria-expanded` and `aria-haspopup="dialog"`. The filter panel is a form, not a dialog. |
| Motion            | Animations respect `prefers-reduced-motion`                                                                        |
| Document language | The `lang` attribute follows the selected language                                                                 |

### Gaps

- There is no skip link to the main content.
- No automated accessibility checks run in the repository. Checks such as axe are not
  part of the test suite.
- Screen reader, physical device, and browser matrix testing are not recorded in the
  repository. The [roadmap](roadmap.md) lists them as open work.

## Performance notes

- Series, season, episode, and person pages are lazy-loaded.
- Recommendation requests are limited to two concurrent cold loads in the browser.
- The API client aborts in-flight requests when the language or region preference changes.
- Measured performance work belongs in the react-performance workflow, not in this document.
