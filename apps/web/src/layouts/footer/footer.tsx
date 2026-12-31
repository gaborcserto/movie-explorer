import { useTranslation } from 'react-i18next';
import './footer.scss';

import { Link } from 'react-router';
import { SiThemoviedatabase } from 'react-icons/si';

import { i18n } from '../../i18n';

function Footer() {
  useTranslation();

  return (
    <footer className="footer">
      <div className="footer__content container">
        <Link to="/search" className="footer__title brand">
          <strong>Movie</strong>Explorer
        </Link>
        <nav className="footer__attribution" aria-label="Data sources">
          <a
            className="text-link"
            href="https://www.justwatch.com"
            target="_blank"
            rel="noreferrer"
          >
            JustWatch
          </a>
          <a
            className="text-link"
            href="https://www.omdbapi.com/"
            target="_blank"
            rel="noreferrer"
            title={i18n.t('messages.attribution')}
          >
            OMDb / Brian Fritz
          </a>
          <a
            className="text-link"
            href="https://creativecommons.org/licenses/by-nc/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY-NC 4.0
          </a>
          <a
            className="footer__tmdb text-link"
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noreferrer"
            aria-label="TMDB"
          >
            <SiThemoviedatabase aria-hidden="true" />
          </a>
        </nav>
        <p className="footer__disclaimer">
          This product uses the TMDB API but is not endorsed or certified by
          TMDB.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
