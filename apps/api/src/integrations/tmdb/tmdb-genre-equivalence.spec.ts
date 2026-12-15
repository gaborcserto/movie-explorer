import { equivalentGenreIds } from './tmdb-genre-equivalence';

describe('equivalentGenreIds', () => {
  it('maps Movie concepts split across Series genres into the Series list', () => {
    // Action and Adventure, and Science Fiction and Fantasy, are one Series genre each.
    expect(equivalentGenreIds([28, 12, 878, 14], 'tv')).toEqual([10759, 10765]);
  });

  it('maps Series concepts into the Movie list', () => {
    expect(equivalentGenreIds([10759, 10765, 10768, 10762], 'movie')).toEqual([
      28, 12, 878, 14, 10752, 10751,
    ]);
  });

  it('keeps genres that name the same concept in both lists', () => {
    expect(equivalentGenreIds([18, 80, 9648], 'tv')).toEqual([18, 80, 9648]);
    expect(equivalentGenreIds([18, 80, 9648], 'movie')).toEqual([18, 80, 9648]);
  });

  it('drops concepts without a counterpart in the target list', () => {
    // Horror, Romance and Reality have no counterpart in the other list.
    expect(equivalentGenreIds([27, 10749], 'tv')).toEqual([]);
    expect(equivalentGenreIds([10764], 'movie')).toEqual([]);
  });

  it('returns each target genre once', () => {
    expect(equivalentGenreIds([28, 12, 28], 'tv')).toEqual([10759]);
  });
});
