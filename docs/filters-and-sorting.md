# Filters and sorting

Filters & Sort applies to the Movies and Series browse lists. The panel opens from
the **Filters & Sort** button, and the count badge shows how many filters are applied.
Text search has its own, smaller filter set.

The implementation spans `apps/web/src/components/filter` (UI and URL state), the
API query DTOs in `apps/api/src/movies`, `apps/api/src/series`, and
`apps/api/src/validation/discovery-filters.dto.ts`, and the TMDB list providers.

## Supported filters

| Filter                   | Browse URL parameter                      | Movies                                       | Series                                                  | Text search                                                                      |
| ------------------------ | ----------------------------------------- | -------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Genre                    | `filter` (movies), `seriesGenre` (series) | Yes. TMDB matches all selected genres (AND). | Yes. TMDB matches all selected genres (AND).            | Movies only. Any selected genre matches (OR), applied locally to search results. |
| Release year range       | `yearFrom`, `yearTo`                      | Yes, by primary release date                 | Yes, by first air date                                  | Single year (`year`) only                                                        |
| TMDB rating range        | `rating` (minimum), `ratingMax` (maximum) | Yes                                          | Yes                                                     | Minimum only (movies)                                                            |
| Runtime range (minutes)  | `runtimeMin`, `runtimeMax`                | Yes, 1 to 1000. Movie runtime.               | Yes, 1 to 1000. Episode runtime (TMDB `with_runtime`).  | No                                                                               |
| Streaming providers      | `providers`, `providerRegion`             | Yes. Any selected provider matches (OR).     | Yes                                                     | No                                                                               |
| Availability types       | `availability`                            | Yes                                          | Yes                                                     | No                                                                               |
| My Services              | `services`                                | Yes                                          | Yes                                                     | No                                                                               |
| Sort field and direction | `sorting`, `order`                        | Yes                                          | Yes                                                     | Relevance only                                                                   |

Availability types are `flatrate`, `free`, `ads`, `rent`, and `buy`. Provider and
availability filters use the header region, so the API requires `watchRegion` with them.

Parameter names come from the web app's URL state. The API accepts `releaseYearFrom`,
`releaseYearTo`, `minimumRating`, `maximumRating`, `runtimeMin`, `runtimeMax`,
`providers`, `watchRegion`, `monetization`, `sort`, and `sortOrder`. The series list accepts
the same release, rating, runtime, provider, and availability parameters. The web app maps
the URL parameters onto these.

## Sorting

| Media  | API `sort` values                               | Web default  |
| ------ | ----------------------------------------------- | ------------ |
| Movies | `popularity`, `title`, `releaseDate`, `rating`  | `popularity` |
| Series | `popularity`, `firstAirDate`, `rating`, `title` | `popularity` |

- Movies: `sortOrder` accepts `asc` or `desc`. When omitted, `title` sorts ascending
  and every other field sorts descending.
- Series: `order` accepts `asc` or `desc` and defaults to `desc`, including for `title`.
- Text search has no sort control and always uses relevance.

## Draft and applied state

- The panel opens with the applied values from the URL. Edits change a local draft
  only. Results and the URL stay the same until **Apply**.
- **Reset** clears the draft to the unfiltered state. It does not change results or
  the URL until **Apply**.
- **Apply** is disabled while any value is invalid or a range is reversed. When
  enabled, it writes the draft to the URL, which refreshes the results.
- Reopening the panel starts from the applied values again, so unapplied edits are
  discarded.
- When **My Services** is on, Apply clears manually selected providers and keeps only
  the flag. The saved services are resolved when the request is made.

## URL behavior

- Every applied filter is in the URL, so a filtered view can be shared or bookmarked.
- Invalid URL values are dropped. A reversed year or rating range is dropped entirely.
- Release years must be between 1870 and 9999. The year slider covers 1870 through the
  current year plus 10.
- Ratings use 0.5 steps from 0.5 to 10.
- Runtime must be between 1 and 1000 minutes.
- Provider IDs are kept with `providerRegion`. A selection applies only in the region
  it was chosen in.
- A maximum of 20 provider selections is kept.

## Pagination and results

- Browse lists request one TMDB page per API call. The `page` parameter is 1 to 500.
- Totals reported by the API are TMDB counts, not guaranteed reachable results.
  Accessible pages are capped at 500.
- **Hide watched** is toggled in the Navigation Drawer. When enabled, hidden titles are
  removed on the client after each page loads. When hidden titles leave a short page, the list loads up to three
  additional pages automatically. Hiding is local and does not change the API response.

## Limitations

- TMDB discover endpoints do not accept search text. The API rejects advanced filters
  combined with text search, with `Advanced filters are not supported with text search`.
- Provider and availability filters require `watchRegion`. The API responds with an
  error when they are used without it.
- Age certification, country of origin, and original language filters are not
  available. The API query contracts do not define them.
- Series runtime filters match episode runtime, which TMDB compares with each show's
  episode lengths. Results can include shows with an episode outside the selected range.
- Text search supports only relevance sorting and the minimum-rating and genre filters
  described above.
- The homepage sections, recommendation rows, and streaming discovery are not filtered
  by these controls.
  Personalized recommendations always exclude Favorites and Watched titles; see
  [recommendations](recommendations.md).
