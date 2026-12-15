# Library and preferences

The Library is a guest-only collection stored in the browser. There are no accounts and
no server-side storage. This document covers the Library, its storage schema, and the
language, region, and browsing preferences.

## Library collections

| Collection | Purpose                | Recommendations                                               |
| ---------- | ---------------------- | ------------------------------------------------------------- |
| Favorites  | Titles the guest likes | Favorites seed personalized homepage recommendations          |
| Watched    | Titles already seen    | Watched titles are excluded from personalized recommendations |
| Watchlist  | Titles to watch later  | Does not seed or exclude recommendations                      |

- Each collection holds movies and series separately. A title is identified by its
  media type and TMDB ID.
- Membership is independent. A title can be in Favorites, Watched, and Watchlist at once.
- The **Library** page at `/library` shows one collection per tab, selected with the
  `collection` parameter. The default is `favorites`.
- Card and detail-page controls add and remove titles from each collection.

## Storage

| Key                                      | Contents                                     | Version   |
| ---------------------------------------- | -------------------------------------------- | --------- |
| `movie-explorer.personal-library`        | Library items and collection flags           | Schema v3 |
| `movie-explorer.preferences.v1`          | `language` (`en-US` or `hu-HU`) and `region` | v1        |
| `movie-explorer.browsing-preferences.v1` | `hideWatched` and `servicesByRegion`         | v1        |

### Library migrations

- Schema v1 stored Watchlist entries as Favorites. Those entries move into Favorites
  when v1 data is read.
- Schema v2 had no Watchlist flag. Watchlist membership is `false` after migration.
- Schema v3 is current. Before migrating v1 or v2 data, the app keeps a copy under
  `movie-explorer.personal-library.v<version>-backup`.
- Data written by a newer app version is preserved but may not survive a reload. The
  app shows a warning in that case.
- Data with an unsupported version is preserved, with the same warning.

Homepage recommendations listen for storage events and reload the Library when another
tab changes it.

### Preferences

- Language and region are read from `movie-explorer.preferences.v1`. Missing or
  invalid values fall back to `en-US` and `US`.
- Changing the language changes the UI and the content language of API requests. The
  document `lang` attribute follows the language.
- Changing the region changes the streaming region and the provider filters. Requests
  in flight for the previous preference are aborted.
- Language and region are guest preferences. They are not synced.

### Hide watched

**Hide watched** is set in the navigation drawer. It hides titles in the Watched
collection from browse lists. The setting is stored in
`movie-explorer.browsing-preferences.v1`. Hiding happens on the client; see
[filters and sorting](filters-and-sorting.md#pagination-and-results). Homepage sections
and recommendation rows are not filtered by this setting.

## Privacy

- The Library and preferences stay in the browser. Clearing site data removes them.
- The personalized recommendations request sends Favorite IDs (up to three seeds) and
  Favorite and Watched IDs (up to 1000) for exclusion. It sends no other personal data.
  See [recommendations](recommendations.md).

## Limitations

- The Library is per browser and per origin. It is not available on other devices.
- There are no accounts, sync, or merge rules. These are planned future work; see the
  [roadmap](roadmap.md).
- Storage can be unavailable in some browser modes. In that case the app cannot
  persist changes.
