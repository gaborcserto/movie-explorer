import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  FaClapperboard,
  FaHouse,
  FaRegFolderOpen,
  FaTv,
  FaUsers,
} from 'react-icons/fa6';

import './primaryNavigation.scss';

type NavigationTarget = 'discover' | 'all' | 'movies' | 'tv' | 'people';
export type PrimaryNavigationMode = 'home' | 'results' | 'library' | 'drawer';

export interface PrimaryNavigationProps {
  mode: PrimaryNavigationMode;
  activeView: string;
  query?: string;
  onNavigate?: () => void;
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
  const targets: readonly NavigationTarget[] =
    mode === 'results'
      ? ['all', 'movies', 'tv', 'people']
      : ['discover', 'movies', 'tv'];

  const targetTo = (target: NavigationTarget) => {
    if (target === 'discover') {
      return '/';
    }

    if (mode === 'library' || mode === 'drawer') {
      return `/?view=${target}`;
    }

    const next = new URLSearchParams(params);

    if (target === 'movies') {
      if (mode === 'home') {
        next.set('view', 'movies');
      } else {
        next.delete('view');
      }
    } else {
      next.set('view', target);
    }

    return { pathname: location.pathname, search: next.toString() };
  };

  return (
    <nav
      className={`search-views${mode === 'drawer' ? ' search-views--drawer' : ''}`}
      aria-label={t(
        mode === 'drawer' ? 'navigation.drawerLabel' : 'navigation.label'
      )}
    >
      {targets
        .filter((target) => mode !== 'results' || query || target !== 'all')
        .map((target) => (
          <Link
            key={target}
            to={targetTo(target)}
            aria-current={activeView === target ? 'page' : undefined}
            onClick={onNavigate}
          >
            {target === 'discover' && <FaHouse aria-hidden="true" />}
            {target === 'tv' && <FaTv aria-hidden="true" />}
            {target !== 'discover' &&
              target !== 'people' &&
              target !== 'tv' && <FaClapperboard aria-hidden="true" />}
            {target === 'people' && <FaUsers aria-hidden="true" />}
            {t(`navigation.${target}`)}
          </Link>
        ))}
      <Link
        className="search-views__library"
        to="/library"
        aria-current={activeView === 'library' ? 'page' : undefined}
        onClick={onNavigate}
      >
        <FaRegFolderOpen aria-hidden="true" />
        {t('navigation.library')}
      </Link>
    </nav>
  );
}
