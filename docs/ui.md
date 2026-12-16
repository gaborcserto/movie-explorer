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
| `cardCarousel`                                            | Shared horizontal card carousel (`useCardCarousel`, controls, viewport) used by recommendation rows and Recently Viewed; arrows appear only when cards overflow |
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

### Colour conventions

Approved and final. Colours are defined only in `assets/scss/_colors.scss`. Do not add
component-level accent shades, and do not revert these roles for contrast reasons without a
new decision recorded here.

| Token | Value | Role |
| --- | --- | --- |
| `$red-action` | `#ce443c` | **Primary.** Filled action backgrounds with white bold text (4.65:1 on the fill), and borders, focus rings, underlines, selected fills, and graphic indicators. |
| `$red-text` | `#e8674d` | **Secondary.** Accent-coloured text, icons, branding, ratings, and hover states. Contrast: 4.85:1 on `#232323`, 6.48:1 on black, about 5.0–5.4:1 over the hero overlay. |
| `$filters-trigger-accent` | `#d32f3f` | Approved exception: Filters & Sort hover border and focus outline only |
| `$control-border` | `#707070` | Standard outline borders and range inputs (3:1 on `#232323`) |

Applied roles:

- Primary filled buttons (Search, Explore title, Apply, error actions, `btn btn--primary`):
  primary background, white text, weight 700.
- Regular Show more and Show less (`btn btn--expand btn--action`): outlined, not filled. Border
  and text use `$red-text`, the background is transparent, and the weight is 500. Hover and
  focus reuse the shared action states, which give a primary tint, a white label, and a primary
  focus outline. Retry and recovery actions stay on `btn--outline`.
- Streaming provider expansion controls: borderless and transparent, with secondary label and
  chevron.
- Card ratings: secondary star and numeric value. Card titles use the secondary accent on
  hover and keyboard focus, without an underline.
- Navigation: hover uses the secondary text, and the selected tab keeps white text. The
  primary underline indicator stays.
- Header language and region selector: secondary text and globe.
- Header and footer branding: the same `.brand` class and styles, in secondary. "Movie" is
  weight 900 and "Explorer" is weight 400. The footer background is black, the same as the
  header bar.
- Detail-hero TMDB and IMDb ratings: white logos and white scores (approved neutral treatment).
- Footer text links (JustWatch, OMDb, licence): secondary accent on hover and keyboard focus, with underline. The TMDB logo link uses the same secondary hover colour, without an underline. The logo glyph uses currentColor.
- Header and hero backdrop: solid black (`$black`) with one pseudo-element (`.header:before`) holding the poster collage at opacity 0.15, blurred 3px. No gradient or overlay layer. The header has a full-width 10px bottom separator in `$red-action`, applied the same way on every hero header. The same class serves the homepage search hero, detail, person, and library heroes.
- Standard controls: 36px high, 14px text, 8px 16px padding, 4px radius. Show more and
  Filters & Sort size to content. Watched and Use my services fill the drawer.
- Filters & Sort trigger: grey `$control-border` outline, white text and icon, transparent
  background. Its hover and focus use the exception above, and its layout is fixed. Filter
  chip hover text stays white so the trigger keeps its appearance.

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

### Request lifecycle

- **React Strict Mode** stays enabled. In development it runs each mount effect twice, so the
  first run's request is cancelled and the second completes. Network panels show an aborted
  request followed by a completed one. This is expected and is not removed.
- **Shared frontend requests** (`util/requestCache.ts`) back two lookups. Feed pages (the
  endpoint and page, per language and region) are kept for one minute. The streaming provider
  catalog (per language and region) is kept for one minute. Both exist to absorb remount bursts,
  such as Home, Movies, and back. Concurrent consumers share one
  request. Only successful responses are stored, so a failure is retried. A request is cancelled
  only when its last consumer leaves, so a request another section still awaits keeps running.
- **Backend caches** are unchanged. Those are the seed lists, title details, discovery feeds,
  and pools described in [recommendations](recommendations.md) and [TMDB integration](tmdb-integration.md).

Measured in the development environment with Strict Mode, against the live API:

| Navigation or action                         | Before                                                        | After                            |
| -------------------------------------------- | ------------------------------------------------------------- | -------------------------------- |
| Return to Home from Movies or Series         | 6 trending, 2 provider catalog, 1 streaming row requests      | 0 frontend requests              |
| Open the navigation drawer, close and reopen | 2 provider catalog requests per open                          | 0                                |
| Switch to a provider already shown this session | 0                                                          | 0                                |
| Switch to a provider not yet loaded          | 1                                                             | 1                                |
| Movies or Series from Home (first visit)     | 2 (one cancelled by Strict Mode)                              | 2 (unchanged; list endpoints are not in this cache) |
| Favorite toggle with the recommendations row visible | 1 personalized request                                | 1 personalized request           |
| Watchlist or Watched toggle (not in exclusions) | 0 requests                                                 | 0 requests                       |
| Streaming Load more                          | 0 requests (client slice of the cached pool)                  | 0 requests                       |

Backend-to-TMDB calls for the same Home load were 13 cold. Navigating through Movies and Series
added 5 calls, and returning to Home added none. Frontend-to-backend counts include only the
calls listed above. Cold first-load frontend counts were not captured by the recorder, because
it was installed after the page started.

Cache lifetimes and freshness bounds. Browser HTTP caching does not extend these responses:
discovery and provider responses carry no `Cache-Control` or `Last-Modified`, so browsers apply
no heuristic freshness. The combined bounds are:

| Data                          | API fresh | Browser fresh | Worst-case fresh age | Outage stale fallback (API) |
| ----------------------------- | --------- | ------------- | -------------------- | --------------------------- |
| Discovery feeds, streaming    | 5 min     | 1 min         | 6 min                | 30 min                      |
| Provider catalog              | 5 min     | 1 min         | 6 min                | 60 min                      |
| Popular and top-rated pools   | 30 min    | none          | 30 min               | 30 min                      |

The browser layer can extend stale fallback by at most its one-minute window.

Limitation: a mounted section keeps the rows it loaded for as long as it stays mounted. A Home
page left open is not refreshed until it remounts or the page reloads. This is existing behavior;
a refresh timer would add state that the current design does not need, so it is recorded here.

Cache keys (browser). Feed pages use language, region, endpoint (section or streaming provider
with its region), and page. The media type is not part of the key, because the request does not
carry it; the media filter is applied after the response. The provider catalog uses language and
region. Tests cover locale, region, provider, and media-type isolation in `discoverFeed.test.ts`.

Race handling. A request stops only when its last consumer leaves. A request superseded after that
cannot write its response over a newer one. A request that is already aborted when it is made
does not start.

Regression tests: `util/requestCache.test.ts` (sharing, freshness, failures, cancellation, superseded
responses, and capacity), `features/streaming/useStreamingProviderCatalog.test.tsx` (one catalog request for
all consumers and across remounts, the Strict Mode pair, and retry), and
`pages/homePage/discoverFeed.test.ts` (one request for the Trending endpoint shared by three
sections, retry after failure, and a shared request that stays alive while one consumer
leaves). The test setup clears these caches before each test, so responses never carry over
between tests.
