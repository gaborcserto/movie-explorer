import { Link, useLocation } from 'react-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import HeaderSearch from '../../components/search/headerSearch';
import PreferencesControls from '../../features/preferences/preferencesControls';
import NavigationDrawer from './navigationDrawer';

function Header() {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);

  const closeMenu = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setVisible(false);
    } else {
      setClosing(true);
    }
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => {
      setVisible(false);
      setClosing(false);
    }, 220);

    return () => window.clearTimeout(timer);
  }, [closing]);
  const showSearch = /^\/(movie|series|person|tv)\//.test(pathname);
  const showLibrarySearch = pathname === '/library';
  const isSearchPage =
    pathname === '/' ||
    pathname === '/search' ||
    pathname.startsWith('/search/');

  return (
    <header
      className={`app-header${isSearchPage ? ' app-header--search' : ''}`}
    >
      <div className="app-header__inner container">
        <Link to="/" className="brand app-header__brand">
          <strong>Movie</strong>Explorer
        </Link>
        <div className="app-header__actions">
          {(showSearch || showLibrarySearch) && <HeaderSearch />}
          <PreferencesControls
            key={visible ? 'drawer-open' : 'drawer-closed'}
          />
          <button
            type="button"
            className="app-header__menu"
            aria-label={t('settings.menu')}
            aria-haspopup="dialog"
            aria-expanded={visible && !closing}
            onClick={() => {
              if (visible && !closing) closeMenu();
              else {
                setClosing(false);
                setVisible(true);
              }
            }}
          >
            <span className="app-header__menu-icon" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>
      {visible && <NavigationDrawer open={!closing} onClose={closeMenu} />}
    </header>
  );
}

export default Header;
