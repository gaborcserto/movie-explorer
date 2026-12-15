import { useLocation, useParams, useSearchParams } from 'react-router';

import SearchResults from '../../components/list/searchResults';
import { FILTER_PARAM_KEYS } from '../../components/filter/filterState';
import Details from '../../components/details';
import Search from '../../components/search';
import DiscoverPage from './discover';

function HomePage() {
  const { movieId } = useParams();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();

  if (movieId) {
    return <Details />;
  }

  const hasBrowseState =
    FILTER_PARAM_KEYS.some(
      (key) =>
        key !== 'sorting' && key !== 'order' && Boolean(searchParams.get(key))
    ) ||
    Boolean(searchParams.get('page')) ||
    Boolean(
      searchParams.get('view') &&
      searchParams.get('view') !== 'movies' &&
      searchParams.get('view') !== 'discover'
    ) ||
    Boolean(
      searchParams.get('sorting') &&
      searchParams.get('sorting') !== 'popularity'
    ) ||
    Boolean(searchParams.get('order') && searchParams.get('order') !== 'desc');
  const showDiscovery =
    pathname === '/' &&
    (searchParams.get('view') === 'discover' ||
      (!hasBrowseState && !searchParams.has('view')));

  return (
    <main className="main" tabIndex={-1}>
      <Search />
      <SearchResults>{showDiscovery && <DiscoverPage />}</SearchResults>
    </main>
  );
}

export default HomePage;
