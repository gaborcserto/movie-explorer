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
