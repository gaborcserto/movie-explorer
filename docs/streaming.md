# Streaming availability

Movie Explorer shows where titles can be watched in one region at a time. Availability
comes from TMDB watch-provider data and is not verified by the application. The app
does not link accounts, track arrival dates, or search across providers.

## Regions

- A region is an ISO 3166-1 alpha-2 code, such as `US` or `HU`.
- The header region is a guest preference, stored in the browser. It drives watch
  providers, streaming discovery, provider filters, and availability types.
- The default region is `US` for the web app.

## Detail pages

Movie and series detail pages show a watch-provider panel from
`GET /movies/:id/watch-providers` and `GET /series/:id/watch-providers`. The API
returns three categories for the selected region:

| API category | Shown as  | TMDB source           |
| ------------ | --------- | --------------------- |
| `flatrate`   | Streaming | Subscription services |
| `rent`       | Rent      | Rental offers         |
| `buy`        | Buy       | Purchase offers       |

Each category lists providers with logos. The panel links to the TMDB watch page for
the region, using an `https` link only. `free` and `ads` appear only as discover
filter types, not as detail-page categories.

## Streaming discovery

| Endpoint                                                          | Purpose                                   | Region                                   |
| ----------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------- |
| `GET /discover/providers?region=`                                 | Streaming providers available in a region | `region` query parameter, default `HU`   |
| `GET /discover/streaming/:providerId?region=&page=`               | Movies and series on one provider         | `region` query parameter, default `HU`   |
| `GET /discover/streaming-movies` and `/discover/streaming-series` | Homepage streaming feeds                  | `watchRegion` query parameter (see note) |

The homepage shows up to six featured providers. They come from a built-in reference
list of provider names, and the remaining slots come from the regional provider catalog.

### Provider ranking

A provider feed loads one bounded candidate pool per provider and region. The pool is
built from the first two TMDB pages of Movies and of Series on the provider
(`with_watch_monetization_types=flatrate`, popularity order), plus Series with an episode
in the past year, and the current-relevance lists below. It is cached for five minutes
and returned in full on the first page. Load more reveals the rest on the client.

Current-relevance lists (one request each, shared by every provider):

- `/tv/on_the_air` (two pages): Series airing now or within the next week.
- `/trending/tv/week` and `/trending/movie/week`: the weekly trending lists.

A failed current-relevance list only removes its signal. It does not fail the pool.

Movies and Series are ranked separately and then merged.

| Component    | Weight | Basis                                                                                                                                  |
| ------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Popularity   | 0.40   | Log scale, saturating at 400. Series values are divided by 4 first (see below).                                                         |
| Currentness  | 0.25   | Movies: recency of release, two-year decay. Series: 1 when on the air, 0.5 with an episode in the past year, weighted by audience evidence. |
| Trending     | 0.15   | Linear credit by position in the weekly trending list (20 places). Zero when not listed.                                               |
| Confidence   | 0.20   | Vote certainty (`votes / (votes + 500)`) times rating divided by 10. Unknown votes or ratings earn nothing.                             |

Missing data earns no credit. A series with an unknown vote count gets no currentness
credit either, so activity needs audience evidence.

TMDB popularity is not comparable across media types. On the same sort, live Series values
ran about 3.4 to 4.4 times Movie values, so Series popularity is divided by 4 before
scoring.

The merge keeps each media type in its own order. It alternates types to balance the mix,
and it takes the other type's best title only when that title scores at least 85% of the best
remaining title. The first five cards therefore tend toward two or three of each type, and
weak titles are not promoted just to reach the balance.

### Measured effect (Netflix, Hungary, live TMDB)

| Measure                                              | Before refinement | After refinement |
| ---------------------------------------------------- | ----------------- | ---------------- |
| Top-20 Series with ended or canceled status          | 1 of 10           | 3 of 10          |
| Top-20 non-scripted, kids, or wrestling Series       | 4 of 10           | 1 of 10          |
| Law & Order: SVU, top-20 position                     | 2                 | 2                |
| Raw, top-20 position                                 | 4                 | 16               |
| Sesame Street, top-20 position                       | 6                 | not in top 20    |

Top 20 is the first page of the pool. Ranking is a judgment on TMDB data, not on viewing
data. A title that is airing with a large audience (Law & Order: SVU) still ranks high,
which is intended. Series with thin vote evidence, such as wrestling and daily kids
programming, lose most of their current-activity credit. Series that are historically
popular but not current move down. Well-rated ended series such as Outlander can now
appear where they earlier did not.

### Known limits of this ranking

- Release and first-air dates are not streaming arrival dates.
- TMDB popularity and trending are not provider viewing data.
- The on-air and recent-episode lists are TMDB's view of broadcast activity, not
  availability on the selected provider.
- Non-scripted content is not excluded. It loses ranking credit only through the vote
  evidence and currentness rules above.
- The pool is bounded (about 80 titles). It is not the complete provider catalog.

## My Services

- **My Services** is a saved list of providers for each region. It is stored as
  `servicesByRegion` in `movie-explorer.browsing-preferences.v1`.
- Turning on **My Services** in the filter panel applies the saved providers for the
  header region. The filter stores only the flag; the saved providers are resolved
  when the request is made.
- Saved services for one region do not affect another region.
- Saved services are browser-local. The server does not store them.

## Availability filters

Availability filters combine with the provider filters and the header region. Use
them to narrow browse lists to titles available through a subscription (`flatrate`),
free or ad-supported offers (`free`, `ads`), or rental and purchase (`rent`, `buy`).
Any selected type matches. See [filters and sorting](filters-and-sorting.md).

## Known limitations

- Streaming discovery shows what TMDB reports for the region. It does not confirm
  catalog changes or arrival dates.
- The app does not provide cross-provider search, provider account linking, or
  user-selected sources beyond the header region.
- Region defaults differ between endpoints; see the note below.

## Note on region defaults

The discover provider endpoints default `region` to `HU`. Other endpoints read
`watchRegion` and default to `US`, which the request middleware sets. The homepage
streaming feeds use the requested `watchRegion` value, and their `HU` constant applies
only when no request context exists. Clients should always send an explicit region.
This inconsistency is recorded in the [roadmap](roadmap.md#known-issues).
