import { useTranslation } from 'react-i18next';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import type { MovieDetails } from '@movie-explorer/contracts';

import { scrollToTopState } from '../../../util/navigationState';
import { i18n } from '../../../i18n';
import { SectionRecovery } from '../recovery';
import CastPreview from './castPreview';
import {
  getMoviePersonCredits,
  hasPersonId,
  type MoviePersonCredit,
} from './personCredits';
import useCrewPreview from './useCrewPreview';

function CreditNames({ people }: { people: MoviePersonCredit[] }) {
  useTranslation();

  return people.map((person) => (
    <Fragment key={person.key}>
      {hasPersonId(person.id) ? (
        <Link
          to={`/person/${person.id}`}
          state={scrollToTopState}
          className="person-credit-link text-link"
        >
          {person.name}
        </Link>
      ) : (
        person.name
      )}
    </Fragment>
  ));
}

function CrewGroup({
  groupKey,
  label,
  people,
  measurement = false,
}: {
  groupKey: string;
  label: string;
  people: MoviePersonCredit[];
  measurement?: boolean;
}) {
  useTranslation();

  const headingId = `crew-${groupKey}-heading`;
  const groupClass = `crew-group crew-group--${groupKey}`;

  return (
    <section
      className={groupClass}
      aria-labelledby={measurement ? undefined : headingId}
    >
      <h3 id={measurement ? undefined : headingId}>{label}</h3>
      <ul className="crew-group__people">
        {people.map((person) => (
          <li key={person.key}>
            <CreditNames people={[person]} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CrewGroups({
  groups,
  visibleKeys,
  groupId,
  measurement = false,
}: {
  groups: { key: string; label: string; people: MoviePersonCredit[] }[];
  visibleKeys: string[];
  groupId: string;
  measurement?: boolean;
}) {
  useTranslation();

  const visiblePeople = new Set(visibleKeys);

  return (
    <div className="crew-groups" id={measurement ? undefined : groupId}>
      {groups.map(({ key: groupKey, label, people: groupPeople }) => {
        const visible = measurement
          ? groupPeople
          : groupPeople.filter((person) => visiblePeople.has(person.key));

        return visible.length > 0 ? (
          <CrewGroup
            key={groupKey}
            groupKey={groupKey}
            label={label}
            people={visible}
            measurement={measurement}
          />
        ) : null;
      })}
    </div>
  );
}

/** Movie cast and crew; crew moves beside cast on desktop when it fits. */
export default function MovieCredits({
  movieData,
  recover,
}: {
  movieData: MovieDetails;
  recover: (signal: AbortSignal) => Promise<void>;
}) {
  useTranslation();

  const { cast, directors, writers, producers } =
    getMoviePersonCredits(movieData);
  const crewGroups = [
    { key: 'directors', label: i18n.t('ui.directors'), people: directors },
    { key: 'writers', label: i18n.t('ui.writers'), people: writers },
    { key: 'producers', label: i18n.t('ui.producers'), people: producers },
  ].filter((group) => group.people.length > 0);
  const showCastSection = cast.length > 0 || Boolean(movieData.sections);
  const showCrewSection =
    crewGroups.length > 0 || movieData.sections?.credits.status === 'available';
  const crewPeople = [
    ...new Set(
      crewGroups.flatMap((group) => group.people.map((person) => person.key))
    ),
  ];

  const castSectionRef = useRef<HTMLElement>(null);
  const crewMeasurementRef = useRef<HTMLElement>(null);
  const [crewFitsCast, setCrewFitsCast] = useState(false);

  useLayoutEffect(() => {
    const breakpoint = window.matchMedia?.('(min-width: 992px)');

    const measure = () => {
      const castSection = castSectionRef.current;
      const crewMeasurement = crewMeasurementRef.current;
      const castHeight = castSection?.getBoundingClientRect().height ?? 0;
      const crewHeight = crewMeasurement?.getBoundingClientRect().height ?? 0;
      const fits = Boolean(
        cast.length > 0 &&
        (breakpoint?.matches ?? window.innerWidth >= 992) &&
        castHeight > 0 &&
        crewHeight > 0 &&
        crewHeight <= castHeight
      );

      setCrewFitsCast((current) => (current === fits ? current : fits));
    };

    measure();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);

    if (castSectionRef.current) {
      observer?.observe(castSectionRef.current);
    }
    if (crewMeasurementRef.current) {
      observer?.observe(crewMeasurementRef.current);
    }

    breakpoint?.addEventListener('change', measure);

    return () => {
      observer?.disconnect();
      breakpoint?.removeEventListener('change', measure);
    };
  }, [cast.length, crewPeople.length, movieData.id]);

  const crewPreview = useCrewPreview(crewPeople, movieData.id, crewFitsCast);

  if (!showCastSection && !showCrewSection) {
    return null;
  }

  return (
    <div
      className={`cast-crew-layout${
        showCastSection !== showCrewSection ? ' cast-crew-layout--single' : ''
      }`}
    >
      {showCastSection && (
        <section
          ref={castSectionRef}
          className="details-section"
          aria-labelledby="cast-heading"
        >
          <div className="details-section__heading">
            <h2 id="cast-heading">{i18n.t('ui.cast')}</h2>
          </div>
          <SectionRecovery
            label={i18n.t('ui.credits')}
            availability={movieData.sections?.credits}
            recover={recover}
          />
          {movieData.sections?.credits.status === 'available' &&
            cast.length === 0 && <p>{i18n.t('ui.no_cast_available')}</p>}
          <CastPreview
            key={movieData.id}
            members={cast}
            responsiveInitialCounts={{
              tabletAndMobile: 10,
              desktop: 12,
              wideDesktop: 12,
            }}
          />
        </section>
      )}

      {showCrewSection && (
        <section
          className="details-section movie-crew-section"
          aria-labelledby="crew-heading"
        >
          <div className="details-section__heading">
            <h2 id="crew-heading">{i18n.t('ui.crew')}</h2>
          </div>
          {crewGroups.length === 0 && <p>{i18n.t('ui.no_crew_available')}</p>}
          {crewPreview.summary}
          <CrewGroups
            groups={crewGroups}
            visibleKeys={crewPreview.visible}
            groupId={crewPreview.groupId}
          />
          {crewPreview.controls}
          <section
            ref={crewMeasurementRef}
            className="details-section movie-crew-measurement"
            aria-hidden="true"
            inert
          >
            <div className="details-section__heading">
              <h2>{i18n.t('ui.crew')}</h2>
            </div>
            <p className="cast-count">
              {i18n.t('messages.shownCount', {
                shown: crewPeople.length,
                count: crewPeople.length,
                kind: i18n.t('ui.crew_members'),
              })}
            </p>
            <CrewGroups
              groups={crewGroups}
              visibleKeys={crewPeople}
              groupId={crewPreview.groupId}
              measurement
            />
          </section>
        </section>
      )}
    </div>
  );
}
