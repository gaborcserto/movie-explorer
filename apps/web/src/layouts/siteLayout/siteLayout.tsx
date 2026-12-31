import { Outlet, useLocation } from 'react-router';

import PrimaryNavigation from '../../components/navigation';
import Search from '../../components/search';
import PersistenceNotice from '../../features/library/persistenceNotice';
import Footer from '../footer';
import Header from '../header';

function SiteLayout() {
  const { pathname } = useLocation();
  const isDetailRoute = /^\/(movie|series|person|tv)\//.test(pathname);
  const headerVariant = isDetailRoute ? 'compact' : 'expanded';
  const hasPageHeading =
    pathname === '/library' ||
    isDetailRoute ||
    (!pathname.startsWith('/search') &&
      pathname !== '/' &&
      pathname !== '/news');

  return (
    <div className={`App App--${headerVariant}`}>
      <Header variant={headerVariant} />
      {headerVariant === 'expanded' && (
        <Search headingLevel={hasPageHeading ? 2 : 1} variant="expanded" />
      )}
      {headerVariant === 'expanded' && (
        <div className="search-toolbar list__container container">
          <div className="search-toolbar__content">
            <PrimaryNavigation mode="site" />
          </div>
        </div>
      )}
      <PersistenceNotice />
      <Outlet />
      <Footer />
    </div>
  );
}

export default SiteLayout;
