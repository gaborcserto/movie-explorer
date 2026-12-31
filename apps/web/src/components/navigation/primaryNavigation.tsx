import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  FaClapperboard,
  FaHouse,
  FaNewspaper,
  FaRegFolderOpen,
  FaTv,
  FaUsers,
} from 'react-icons/fa6';

import usePreferencesStore from '../../features/preferences/preferencesStore';
import './primaryNavigation.scss';

type NavigationTarget =
  | 'discover'
  | 'all'
  | 'movies'
  | 'tv'
  | 'people'
  | 'news';
export type PrimaryNavigationMode = 'site' | 'results' | 'drawer';

export interface PrimaryNavigationProps {
  mode: PrimaryNavigationMode;
  activeView?: string;
  query?: string;
  onNavigate?: () => void;
}

function getSiteActiveView(pathname: string, params: URLSearchParams) {
  if (pathname === '/news') return 'news';
  if (pathname === '/library') return 'library';
  if (pathname.startsWith('/movie/')) return 'movies';
  if (/^\/(series|tv)\//.test(pathname)) return 'tv';
  if (pathname.startsWith('/person/')) return '';

  const view = params.get('view');

  if (view === 'movies' || view === 'tv') return view;

  return pathname === '/' || pathname.startsWith('/search') ? 'discover' : '';
}

export default function PrimaryNavigation({
  mode,
  activeView,
  query = '',
  onNavigate,
}: PrimaryNavigationProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const [params] = useSearchParams();
  const newsEnabled = usePreferencesStore(
    (state) => state.preferences.newsEnabled
  );
  const selectedView =
    mode === 'results'
      ? activeView
      : getSiteActiveView(location.pathname, params);
  const navigationLabel = {
    site: 'navigation.label',
    results: 'navigation.resultsLabel',
    drawer: 'navigation.drawerLabel',
  } as const;
  const targets: readonly NavigationTarget[] =
    mode === 'results'
      ? ['all', 'movies', 'tv', 'people']
      : ['discover', 'movies', 'tv', 'news'];

  const targetTo = (target: NavigationTarget) => {
    if (target === 'discover') {
      return '/';
    }
    if (target === 'news') {
      return '/news';
    }

    if (mode === 'site' || mode === 'drawer') {
      return `/?view=${target}`;
    }

    const next = new URLSearchParams(params);

    if (target === 'movies') {
      next.delete('view');
    } else {
      next.set('view', target);
    }

    return { pathname: location.pathname, search: next.toString() };
  };

  return (
    <nav
      className={`search-views${mode === 'drawer' ? ' search-views--drawer' : ''}`}
      aria-label={t(navigationLabel[mode])}
    >
      {targets
        .filter(
          (target) =>
            (target !== 'news' || newsEnabled) &&
            (mode !== 'results' || query || target !== 'all')
        )
        .map((target) => (
          <Link
            key={target}
            to={targetTo(target)}
            aria-current={selectedView === target ? 'page' : undefined}
            onClick={onNavigate}
          >
            {target === 'discover' && <FaHouse aria-hidden="true" />}
            {target === 'news' && <FaNewspaper aria-hidden="true" />}
            {target === 'tv' && <FaTv aria-hidden="true" />}
            {target !== 'discover' &&
              target !== 'news' &&
              target !== 'people' &&
              target !== 'tv' && <FaClapperboard aria-hidden="true" />}
            {target === 'people' && <FaUsers aria-hidden="true" />}
            {t(`navigation.${target}`)}
          </Link>
        ))}
      <Link
        className="search-views__library"
        to="/library"
        aria-current={selectedView === 'library' ? 'page' : undefined}
        onClick={onNavigate}
      >
        <FaRegFolderOpen aria-hidden="true" />
        {t('navigation.library')}
      </Link>
    </nav>
  );
}
