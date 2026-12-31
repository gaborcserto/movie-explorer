# Accessibility audit

**Audit date:** 2026-12-31

**Target:** WCAG 2.2 Level A and AA

**Result:** Partial. Browser checks completed more route and state coverage; this report does not claim WCAG conformance.

The audit used the application running locally with live TMDB and RSS data, axe-core
4.14.1, source review, focused Vitest tests, and Chrome 152.0.0. WCAG conformance
applies to complete pages and states; automated scans
cover only detectable rules and do not replace manual evaluation. See the
[W3C WCAG 2.2 Recommendation](https://www.w3.org/TR/WCAG22/).

## Findings and remediation

The issue counts below cover reproduced findings in the routes and states listed
in this report. They do not count criteria that remain unverified.

| Severity | Baseline | Resolved | Remaining confirmed |
| --- | ---: | ---: | ---: |
| Critical | 0 | 0 | 0 |
| High | 0 | 0 | 0 |
| Medium | 5 | 5 | 0 |
| Low | 1 | 1 | 0 |
| Advisory | 0 | 0 | 0 |

| ID | Route/component | Baseline finding and impact | WCAG | Resolution and evidence |
| --- | --- | --- | --- | --- |
| A11Y-01 | All routes, app shell | No skip link; keyboard users had to traverse repeated header controls. | 2.4.1 A | Added a visible-on-focus link to the main landmark. Keyboard-tested at 390 CSS px: first Tab reveals it and Enter focuses `main#main-content`. |
| A11Y-02 | Homepage featured carousel | Negative margins made adjacent 24 × 24 px indicator targets overlap; axe reported three target-size nodes. | 2.5.8 AA | Removed negative margins. Rechecked five 24 × 24 px targets with 8 px separation; homepage axe scan has no violations at desktop or 390 CSS px. |
| A11Y-03 | Cast expansion button | Hungarian accessible name “További szereplők” omitted the visible “Továbbiak” label. | 2.5.3 A | Changed the localized name to “Továbbiak: szereplők”; axe and Vitest check the visible label relationship. |
| A11Y-04 | Gallery expansion buttons | Hungarian names for additional backdrops and posters omitted the visible “Továbbiak” label. | 2.5.3 A | Updated the shared gallery message to start with “Továbbiak”. The loaded movie page has no axe violations. |
| A11Y-05 | Episode neighbor links | Custom names did not match the visible episode label and title text. | 2.5.3 A | Removed redundant `aria-label` values and retained the visible link text as the native accessible name. The episode route has no axe violations. |
| A11Y-06 | Season and episode metadata | axe marked `aria-label` on paragraph elements for manual review; the visible paragraph content already described the metadata. | Advisory | Removed the unsupported, redundant labels. Season and episode metadata remain visible as text. |
| A11Y-07 | Expanded search hero | A nested `<header>` created a second banner landmark on expanded-header routes. | 1.3.1 A | Changed the search hero to a labelled section while preserving its existing presentation. All 19 route patterns now expose one banner and one main landmark. |
| A11Y-08 | Search-result category navigation | Search results used the same accessible name as the site navigation. | 1.3.1 A | Added localized “Search result categories” / “Keresési kategóriák” names. axe reports no duplicate landmark violation. |
| A11Y-09 | Autocomplete options | Added comma punctuation was absent from visible title/year text, violating label-in-name. | 2.5.3 A | Removed the redundant option name and added visible whitespace between title and metadata. English and Hungarian route states pass axe; focused tests assert the option’s visible name. |
| A11Y-10 | Lightbox zoom reset | The reset button’s visible zoom percentage was omitted from its accessible name. | 2.5.3 A | Included the current percentage in the localized accessible name and moved its styling to a stable class selector. |
| A11Y-11 | News article image | Article title was repeated as image alternative text next to the same visible title. | 1.1.1 A | Marked the illustrative article image decorative; the article link retains the visible headline as its accessible name. Tests cover the decorative image and failed-image placeholder. |

The label-in-name findings were discovered on loaded movie and episode states.
The first movie baseline scan completed before all gallery data had settled, so
it is not used as a complete initial node count.

## Milestone status

| ID | Scope | Status | Completed work and remaining coverage |
| --- | --- | --- | --- |
| A11Y-01 | WAVE baseline and issue inventory | PARTIAL | axe and a full route/state inventory completed. WAVE extension/service is unavailable in this environment. |
| A11Y-02 | Semantic HTML and landmarks | PARTIAL | One main landmark and the expected expanded/compact header shape were checked on every supported route pattern; WAVE/manual semantic review remains unavailable. |
| A11Y-03 | Heading hierarchy and document structure | PARTIAL | Page titles, language, route headings, landmarks, and search-result navigation were inspected in all 19 route patterns. Manual reading-order and screen-reader review remain. |
| A11Y-04 | Images and non-text content | PASS | Reviewed image renderers and 19 live routes. Informative portraits/photos have text alternatives; card, publisher, provider and carousel imagery is decorative where adjacent text/control names supply meaning. News image repetition was fixed. |
| A11Y-05 | Cards, links, buttons and accessible names | PASS | 31 axe route/state scans report zero violations. Search options, visible labels, collection controls, carousel, drawer and lightbox states were included. |
| A11Y-06 | Color contrast and visual accessibility | PARTIAL | Measured the focused skip-link pair at 4.65:1. Image-dependent and other state contrast remains unverified. |
| A11Y-07 | Keyboard navigation and focus management | PARTIAL | Keyboard Enter/Escape and focus restoration passed for navigation/filter drawers and photo lightbox; skip-link Tab/Enter passed. Complete tab journeys for all controls and focus-obscuration checks remain. |
| A11Y-08 | Carousel accessibility | PARTIAL | Fixed homepage indicator overlap and checked carousel controls in sampled states. Other carousels need complete keyboard and target-size review. |
| A11Y-09 | Drawer and overlay accessibility | PASS | Navigation and filter drawers were axe-scanned open, keyboard-opened, dismissed with Escape, and returned focus to their trigger. |
| A11Y-10 | Gallery and lightbox accessibility | PASS | Gallery lightbox was opened with Enter, axe-scanned, dismissed with Escape, and returned focus to its image button; controls and errors remain covered by unit tests. |
| A11Y-11 | Forms, search, selects and filters | PARTIAL | Search and filters appeared in sampled scans; full labels, validation and keyboard journeys remain. |
| A11Y-12 | ARIA, dynamic content and status announcements | PARTIAL | Removed redundant paragraph labels and fixed sampled accessible names. Dynamic status announcements need screen-reader review. |
| A11Y-13 | Responsive accessibility, zoom and target sizes | PARTIAL | Home, News and movie detail had no horizontal overflow at 320, 390, 768, 1024, 1280 and 1440 CSS px. Text-spacing overrides and forced-colors/reduced-motion media were checked at 320 px. 200%/400% browser zoom, target-size inventory and orientation checks remain. |
| A11Y-14 | Localization and language accessibility | PASS | Full route sweep used English; the dedicated News route and accessible category names were checked in Hungarian. Document language and translated labels were recorded. |
| A11Y-15 | Automated accessibility regression tests | PARTIAL | 31 live axe-core 4.14.1 route/state scans passed. The full CDP route matrix is audit evidence, not a maintained CI browser test. |
| A11Y-16 | Manual browser and NVDA acceptance | PARTIAL | Sampled keyboard and overlay behavior in Edge. NVDA and full manual acceptance were unavailable. |

## axe-core and WAVE

axe-core **4.14.1** is a direct web development dependency. CI Vitest coverage is
focused on name rules and the Hungarian cast expansion label. Browser
route scans used these WCAG tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
and `wcag22aa`. The test suite does not yet run a full route/state browser matrix.

Final browser scan routes and states:

- `/` and `/?view=movies`
- `/?view=tv`, `/?view=people`, and `/?view=streaming`
- `/search/batman`
- `/library` and `/news`
- `/movie/550`
- `/series/1396`, `/series/1396/seasons/1`, and `/series/1396/seasons/1/episodes/1`
- `/person/287`
- Navigation drawer open, Filters & Sort drawer open, and photo lightbox open

No axe violations remained in those final scans. axe returned incomplete checks
for color contrast on image-heavy pages and for link-in-text-block review on the
episode page. Those results are not counted as violations and still require
manual review. The unsupported paragraph label was removed after the final route
sweep; a fresh season route scan returned zero violations and only the image
contrast incomplete result.

WAVE could not be run: the available browser tooling exposes no WAVE extension or
supported WAVE evaluation service. No WAVE screenshot was attached with the task.
No WAVE counts or conclusions are claimed.

## Contrast results

The skip link uses the existing primary action token. Its focused computed colors
were measured in the browser; this was the only new color combination in scope.

| Foreground | Background | State | Required | Baseline | Final | Result |
| --- | --- | --- | ---: | ---: | ---: | --- |
| `#ffffff` | `#ce443c` | Focused skip link text | 4.5:1 | N/A (link was absent) | 4.65:1 | Pass |

No other color tokens were changed. axe marked contrast checks incomplete on
image-backed content, so contrast over all backdrops and other component states
remains unverified.

## Manual browser checks

| Check | Result | Evidence or limitation |
| --- | --- | --- |
| Skip link | Pass | First Tab focuses a visible link; Enter moves focus to the main landmark. |
| Navigation drawer | Pass for tested state | axe found no violations while open; focus entered the dialog. Escape closed it and restored focus to Menu. |
| Filters & Sort drawer | Partial | axe found no violations while open and focus was inside. Full keyboard/filter journey was not completed. |
| Photo lightbox | Pass for tested state | axe found no violations while open. Escape closed it and returned focus to the thumbnail. |
| Responsive reflow | Partial | Homepage checked at 390 × 844 CSS px; `documentElement.scrollWidth` was 375 px. No overflow observed. 320 px, tablet, and 400% zoom were not checked. |
| Text resize and spacing | Not verified | No browser text-spacing override or 200% text-resize procedure was available in the preview tools. |
| Forced colors | Not verified | Preview tooling has no forced-colors emulation. |
| Reduced motion | Not verified | Preview tooling has no reduced-motion emulation. Existing styles include `prefers-reduced-motion` rules. |
| English and Hungarian | Partial | Browser checks used Hungarian. Vitest checks English default behavior and the Hungarian cast label; full layout checks in both languages were not completed. |
| Browser matrix | Not verified | Chrome 152.0.0 was available; Firefox and WebKit were not exercised. |
| NVDA | Not verified | `nvda.exe` was not found on PATH. No screen-reader output was simulated. |

## WCAG 2.2 A and AA review matrix

Statuses are `PASS`, `FAIL`, `NOT APPLICABLE`, or `NOT VERIFIED`. A result for
one route or automated rule is not promoted to application-wide PASS. “Evidence”
records sampled work; it does not change an unverified criterion to PASS.

| Criterion | Level | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| 1.1.1 Non-text Content | A | PASS | Source review covered shared image renderers, 19 live routes, article cards, provider and rating marks, portraits, gallery images, fallbacks and CSS backgrounds. Duplicate News image text was removed; icon-only controls retain names. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | NOT VERIFIED | Trailer/media behavior, including third-party media, was not reviewed. |
| 1.2.2 Captions (Prerecorded) | A | NOT VERIFIED | Third-party trailer captions were not checked. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | NOT VERIFIED | Third-party trailer alternatives were not checked. |
| 1.2.4 Captions (Live) | AA | NOT VERIFIED | No live-media review. |
| 1.2.5 Audio Description (Prerecorded) | AA | NOT VERIFIED | Third-party trailer audio description was not checked. |
| 1.3.1 Info and Relationships | A | NOT VERIFIED | Main landmarks and one H1 appeared in sampled routes; full structure review remains. |
| 1.3.2 Meaningful Sequence | A | NOT VERIFIED | No full reading-order review. |
| 1.3.3 Sensory Characteristics | A | NOT VERIFIED | Instructions were not audited across all states. |
| 1.3.4 Orientation | AA | NOT VERIFIED | Portrait and landscape were not both checked. |
| 1.3.5 Identify Input Purpose | AA | NOT VERIFIED | Search and preference form purposes need a full autocomplete review. |
| 1.4.1 Use of Color | A | NOT VERIFIED | State communication across all components was not audited. |
| 1.4.2 Audio Control | A | NOT VERIFIED | Embedded media autoplay and audio controls were not reviewed. |
| 1.4.3 Contrast (Minimum) | AA | NOT VERIFIED | axe marked image-dependent contrast checks incomplete. No contrast token was changed in this task. |
| 1.4.4 Resize Text | AA | NOT VERIFIED | 200% text resize was not tested. |
| 1.4.5 Images of Text | AA | NOT VERIFIED | All artwork and text-in-image use was not inventoried. |
| 1.4.10 Reflow | AA | NOT VERIFIED | One 390 px homepage check passed; 320 px and zoom reflow remain. |
| 1.4.11 Non-text Contrast | AA | NOT VERIFIED | Control and focus contrast was not measured state by state. |
| 1.4.12 Text Spacing | AA | NOT VERIFIED | No override test was available. |
| 1.4.13 Content on Hover or Focus | AA | NOT VERIFIED | Tooltips and transient content were not exhaustively reviewed. |
| 2.1.1 Keyboard | A | NOT VERIFIED | Skip link, drawer, and lightbox were sampled; the complete keyboard journey remains. |
| 2.1.2 No Keyboard Trap | A | NOT VERIFIED | Drawer and lightbox Escape/return behavior passed in sampled states. Other states remain. |
| 2.1.4 Character Key Shortcuts | A | NOT APPLICABLE | No single-character keyboard shortcuts were found in the application interaction model. |
| 2.2.1 Timing Adjustable | A | NOT VERIFIED | Time limits were not inventoried application-wide. |
| 2.2.2 Pause, Stop, Hide | A | NOT VERIFIED | Motion and auto-updating content states were not exhaustively reviewed. |
| 2.3.1 Three Flashes or Below Threshold | A | NOT VERIFIED | Flash behavior was not evaluated across embedded media. |
| 2.4.1 Bypass Blocks | A | PASS | Skip link was keyboard-verified and every app `main` target uses `main-content`. |
| 2.4.2 Page Titled | A | PASS | All 19 route patterns exposed a nonempty route-specific title, including English and Hungarian News. |
| 2.4.3 Focus Order | A | NOT VERIFIED | Complete route focus order was not recorded. |
| 2.4.4 Link Purpose (In Context) | A | NOT VERIFIED | axe name checks passed on sampled routes; all link purposes remain to review. |
| 2.4.5 Multiple Ways | AA | NOT VERIFIED | Search and navigation exist; all routes were not checked for alternate discovery paths. |
| 2.4.6 Headings and Labels | AA | NOT VERIFIED | Sampled routes exposed one H1; all heading and control labels need review. |
| 2.4.7 Focus Visible | AA | NOT VERIFIED | Skip link and several controls were observed; every component and state was not checked. |
| 2.4.11 Focus Not Obscured (Minimum) | AA | NOT VERIFIED | Sticky, clipped, and overlay focus positions need full review. |
| 2.5.1 Pointer Gestures | A | NOT VERIFIED | Lightbox gesture alternatives were not exhaustively tested. |
| 2.5.2 Pointer Cancellation | A | NOT VERIFIED | Pointer cancellation behavior was not reviewed. |
| 2.5.3 Label in Name | A | PASS | 31 axe states report no label-content-name mismatch after fixes to autocomplete, lightbox zoom and the earlier Hungarian controls. |
| 2.5.4 Motion Actuation | A | NOT VERIFIED | Device-motion behavior was not inventoried. |
| 2.5.7 Dragging Movements | AA | NOT VERIFIED | Carousel and lightbox alternatives need a complete audit. |
| 2.5.8 Target Size (Minimum) | AA | NOT VERIFIED | Homepage indicators now measure 24 × 24 px with 8 px separation; other targets remain. |
| 3.1.1 Language of Page | A | PASS | Route sweep exposed `lang="en-US"`; Hungarian News exposed `lang="hu-HU"`. |
| 3.1.2 Language of Parts | AA | NOT VERIFIED | Mixed-language provider and title content was not audited. |
| 3.2.1 On Focus | A | NOT VERIFIED | Focus-only context changes were not exhaustively checked. |
| 3.2.2 On Input | A | NOT VERIFIED | Search and filter input changes need a complete context-change review. |
| 3.2.3 Consistent Navigation | AA | NOT VERIFIED | Navigation was sampled, not compared across every route. |
| 3.2.4 Consistent Identification | AA | NOT VERIFIED | Shared controls were not inventoried in all contexts. |
| 3.2.6 Consistent Help | A | NOT APPLICABLE | No help mechanism is provided by the application. |
| 3.3.1 Error Identification | A | NOT VERIFIED | Validation and request errors were not exhaustively reviewed. |
| 3.3.2 Labels or Instructions | A | NOT VERIFIED | Search and filter labels were sampled; form coverage remains. |
| 3.3.3 Error Suggestion | AA | NOT VERIFIED | Recovery suggestions need route-by-route review. |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | NOT APPLICABLE | The application has no legal, financial, or user-submitted irreversible transaction flow. |
| 4.1.2 Name, Role, Value | A | NOT VERIFIED | axe passed sampled routes/states; all custom controls and dynamic states remain. |
| 4.1.3 Status Messages | AA | NOT VERIFIED | Existing status regions were sampled; announcement quality needs screen-reader review. |

## Regression checks

The web Vitest suite now includes an axe-core name check for the translated cast
expansion control and a Hungarian label-in-name regression. Focused command:

```text
npm test --workspace @movie-explorer/web -- src/App.test.tsx src/components/details/credits/castCrew.test.tsx
```

At that audit point, the browser route/state matrix, WAVE comparison, contrast,
zoom, forced-colors, and reduced-motion checks remained open. The follow-up
below records the additional completed checks and remaining limitations.

## A11Y-FINAL acceptance follow-up — 2026-12-31

The earlier audit status was **PARTIAL**. The production-equivalent browser
follow-up used Edge 159.0.4402.78, axe-core 4.14.1, the Vite production build,
live API data from the local NestJS API, and live RSS data. The build used
`VITE_API_BASE_URL=http://localhost:4001`. Browser evidence is in
`.notes/evidence/accessibility-axe.json`.

### Final route and state coverage

The scan covered 19 path patterns: `/`, `/search`, `/search/batman`, the movie,
series, season, episode, and person details, `/library`, `/news`, list views for
movies/series/people/streaming, three legacy `/tv/...` aliases, and a not-found
route. It scanned expanded and compact header variants, live English routes,
and the Hungarian News page. Every route exposed one main landmark; expanded
routes retained the named site navigation and detail routes used the compact
header without horizontal primary navigation.

There were **31 axe scans and zero violations**. States included the default
route states, both drawers open, featured carousel next, expanded and compact
autocomplete, photo lightbox open, expanded biography, News category filter
and load more, collection action, and language selector open. axe marked
image-dependent contrast for manual review on image-backed routes; it did not
report a contrast violation. The episode route also returned a manual
link-in-text-block review result.

### Keyboard, layout and preferences

| Check | Result | Evidence |
| --- | --- | --- |
| Skip link | Pass | Tab focused the visible Hungarian skip link; Enter focused `main#main-content`. |
| Navigation drawer | Pass | Opened by Enter, dismissed by Escape, and returned focus to its trigger. |
| Filters & Sort drawer | Pass | Opened by Enter, dismissed by Escape, and returned focus to its trigger. |
| Photo lightbox | Pass | Opened by Enter, dismissed by Escape, and returned focus to the gallery image button. |
| Responsive reflow | Pass for sampled pages | Home, News and movie detail had no horizontal overflow at 320, 390, 768, 1024, 1280 and 1440 CSS px (18 route/width cells). |
| Text spacing | Pass for sampled News state | WCAG text-spacing overrides applied at 320 CSS px; no horizontal overflow. |
| Forced colors | Pass for rendering check | Edge reported `forced-colors: active`; News remained at one column with no overflow. |
| Reduced motion | Pass for media check | Edge reported `prefers-reduced-motion: reduce`; existing reduced-motion styles remain covered by unit tests. |
| 200% / 400% browser zoom | Not verified | Device-width/reflow coverage does not substitute for testing browser zoom controls. |
| Orientation and complete target-size inventory | Not verified | Portrait viewports were checked; rotation and all control targets were not audited. |

### Tool limits and evidence

- **WAVE:** unavailable; no installed extension or supported WAVE service was
  present. The axe results, source review, computed styles, and manual keyboard
  checks provide alternative evidence, not WAVE results.
- **NVDA:** unavailable; `nvda.exe` was not found. The browser accessibility
  tree was inspected on route scans. That is not equivalent to manual
  screen-reader acceptance.
- **Browser matrix:** Edge/Chromium only. The repository has no configured
  Playwright browser suite; Firefox and WebKit were not exercised.
- **Contrast:** axe returned manual-review items for image-backed content.
  The skip-link pair remains 4.65:1. State-by-state text, control, focus and
  composited-hero contrast measurements are still open.
- **Screenshots:** `.notes/evidence/home-320.png`, `home-768.png`,
  `home-1440.png`, `movie-320.png`, `movie-lightbox-320.png`,
  `news-320.png`, and `person-1440.png`. The complete axe/route/state,
  keyboard, reflow and preference evidence is in
  `.notes/evidence/accessibility-axe.json`.

### Final repository verification

`npm run check:changed` passed for the affected workspaces after both audit
phases. Lint, typecheck, coverage, builds and API e2e passed. Web coverage
completed 147 test files / 1,418 tests; API coverage completed 61 suites / 892
tests with one skipped; infrastructure tests passed 34; API e2e passed 12
suites / 365 tests. The final diff check also passed.

The final accessibility result remains **PARTIAL** because WAVE, NVDA, browser
zoom, complete contrast, orientation, full keyboard journeys, and Firefox/WebKit
acceptance could not be completed. No WCAG 2.2 AA conformance claim is made.
