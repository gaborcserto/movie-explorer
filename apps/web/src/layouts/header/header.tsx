import { Link } from 'react-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Search from '../../components/search';
import PreferencesControls from '../../features/preferences/preferencesControls';
import NavigationDrawer from './navigationDrawer';

function Header({
  variant = 'expanded',
}: {
  variant?: 'expanded' | 'compact';
}) {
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

  return (
    <header
      className={`app-header${variant === 'compact' ? ' app-header--compact' : ''}`}
    >
      <div className="app-header__inner container">
        <Link to="/" className="brand app-header__brand">
          <strong>Movie</strong>Explorer
        </Link>
        <div className="app-header__actions">
          {variant === 'compact' && <Search variant="compact" />}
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
