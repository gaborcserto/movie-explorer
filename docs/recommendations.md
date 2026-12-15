# Recommendations

The app has two recommendation systems. This document describes their current behavior
and serves as the baseline for future recommendation work. Neither system uses an AI
model or stores user data on the server.

| System                   | Where it appears                                                                       | Endpoints                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1. Home recommendations  | Homepage **Recommendations** section, Movies and Series tabs                           | `GET /recommendations/:category`, `POST /recommendations/personalized`                                      |
| 2. Title recommendations | Movie and series detail pages: **Similar**, **Recommendations**, and movie collections | `GET /movies/:id/similar`, `/recommendations`, `/collection`; `GET /series/:id/similar`, `/recommendations` |

## 1. Home recommendations

### Purpose

Show a set of titles on the homepage. When the guest has Favorites or Watched titles,
the set is personalized from them. Otherwise it is a sample from popular titles.

### Inputs

- Favorites and Watched IDs for the selected media type, read from the browser Library
  ([library](library.md)). Watchlist entries are not used.
- The selected media type (`movie` or `tv`).
- The language and region preferences, sent as `language` and `watchRegion`.

### Source selection (web app)

| Library state for the tab          | Request                                                   |
| ---------------------------------- | --------------------------------------------------------- |
| No Favorites and no Watched titles | `GET /recommendations/popular-movies` or `popular-series` |
| Any Favorites or Watched titles    | `POST /recommendations/personalized`                      |

The personalized request sends:

- `favoriteIds`: up to three Favorite IDs, spread across the sorted list. A library with
  one Favorite uses that title; with two or three, all are used.
- `excludedIds`: all Favorite and Watched IDs for the media type, capped at 1000. The
  first 1000 IDs in the sorted order are sent.

A library with Watched titles but no Favorites sends an empty `favoriteIds` list. The
server then uses only the popular fallback, and the response reports `source: "popular"`.

### Personalized candidate selection (API)

1. For each seed (up to three), the API requests TMDB Similar, first page only
   (`/{mediaType}/{id}/similar`, 6-second budget). It also requests the seed's ranking
   metadata (`/{mediaType}/{id}`, 1.5-second budget). The seed lookups run in parallel,
   up to six upstream calls in total.
2. Candidates must match the requested media type, have a positive integer ID, a title,
   and a poster. They must not be a seed, Favorite, or Watched title.
3. Each seed keeps at most the first 10 Similar results. A title that appears for more
   than one seed is merged, and its support count increases.

### Ranking

Each candidate is scored against each seed that produced it (`title-ranking.ts`):

| Component                    | Weight | Basis                                                                                                      |
| ---------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| Genre similarity             | 0.35   | Shared genres, weighted toward the seed's genres                                                           |
| Relevance                    | 0.30   | Position in the Similar list                                                                               |
| Quality and rating proximity | 0.20   | 60% candidate quality (TMDB rating, adjusted by vote count confidence); 40% closeness to the seed's rating |
| Era                          | 0.10   | Release year difference                                                                                    |
| Popularity                   | 0.05   | 70% vote count confidence; 30% popularity                                                                  |

Across seeds, the final score is the average seed score plus 0.12 for each additional
supporting seed. Ties are broken by the average list position, then by ID.

The top 10 results are returned.

### Fallback

When fewer than 10 personalized results remain, the API fills the rest from the
popular pool for the media type (`popular-movies` or `popular-series`). Fallback titles
are filtered with the same rules and scored against the seed profiles, or against a
neutral profile when no seed produced metadata. Fallback never adds a duplicate.

If no personalized result is available and a failure occurred, the API returns that
failure. If the popular fallback also fails, the response is partial or errors.

### Response fields

- `source`: `favorites` (all results personalized), `mixed` (personalized plus fallback),
  or `popular` (fallback only).
- `availability`: `partial` when a seed, metadata lookup, or fallback source failed or
  returned malformed data. Otherwise `available`.

The Swagger description also documents a `404` for the case where seeds fail and no
fallback is available. The service code returns the underlying failure instead, so a
`502`, `504`, or `429` is produced in that case. See the [roadmap](roadmap.md#known-issues).

### Duplicate prevention

- Duplicates are removed within each seed and across seeds, by title ID.
- Favorite, Watched, and seed IDs are excluded before ranking.
- Fallback titles are checked against the results already selected.

### Caching and request behavior

| Layer                       | Behavior                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Personalized response       | Not cached. `Cache-Control: private, no-store`. No retries.                                                         |
| Seed Similar lists          | Not cached. Only the first TMDB page is requested.                                                                  |
| Seed ranking metadata       | Cached for 5 minutes per title, language, and region. Failed lookups are not cached.                                |
| Popular and top-rated pools | Cached for 30 minutes per category, language, and region. Up to five source pages (100 unique candidates) per pool. |
| Random sample response      | `Cache-Control: no-store`. Ten titles are sampled from the cached pool on every request.                            |

The web app limits cold pool loads to two at a time, so one slow row does not block the others.

### Limitations

- Three seeds at most. Only the first Similar page of each seed is used.
- Candidates come from TMDB Similar results. The app does not build its own catalog graph.
- Exclusions are capped at 1000 IDs per request. Beyond that, older Favorites or Watched
  titles can reappear in personalized results.
- Watchlist entries neither seed nor exclude recommendations.
- The category endpoint is not personalized and does not take exclusions. Watched
  titles can appear in it.

## 2. Title recommendations

### Purpose

Show related titles on a movie or series page: **Similar**, **Recommendations**, and
for movies that belong to a collection, the other members of that collection.

### Inputs

- The title ID and media type from the route.
- TMDB Similar and Recommendations lists for the title (`/{mediaType}/{id}/similar`
  and `/{mediaType}/{id}/recommendations`).
- Ranking metadata for the source title, from `/{mediaType}/{id}`.

### Candidate selection and ranking

- The API requests the TMDB list for the requested kind and ranks it against the
  source title's metadata using the same scoring as system 1.
- Up to 10 results are returned, in ranked order.
- Each candidate's score and signals are kept internally and are not part of the public
  card contract.

### Fallback and availability

- If the ranking metadata request fails, the list is still returned, marked `partial`.
- If the TMDB list request fails, the endpoint returns the classified upstream error.

### Movie collections

`GET /movies/:id/collection` returns the collection that a movie belongs to, with the
collection's other members.

| Step              | Behavior                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Reference lookup  | Reads the movie's TMDB details to find its collection. Movies outside a collection have no members to show.             |
| Collection lookup | Reads the collection's TMDB record.                                                                                     |
| Members           | The current movie is excluded. Members are ordered by release date, then by ID. Titles missing release dates sort last. |
| Budget            | Enrichment has a 3-second total budget.                                                                                 |
| Caching           | Membership references are cached for 30 minutes (500 entries). Collections are cached for 30 minutes (100 entries).     |

The web app shows collection members first in the **Similar Movies** row, followed by
TMDB Recommendations and Similar titles, with duplicates removed. Collections come only
from TMDB membership. The app does not maintain franchise data of its own.

### Limitations

- Collection membership is whatever TMDB reports. The app does not add cross-franchise
  groupings.
- Series do not have a collection endpoint.
- Related lists are first pages only.

## Measuring

Recommendation changes should be checked with the API unit tests for ranking
(`title-ranking.spec.ts`, `personalized-recommendations.spec.ts`,
`recommendations.service.spec.ts`), the TMDB pool and related-title specs, and the
recommendation e2e tests in `apps/api/test/recommendations.e2e-spec.ts`. Measured latency
against live TMDB has not been recorded in this repository.
