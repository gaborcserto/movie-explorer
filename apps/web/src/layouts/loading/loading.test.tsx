import { render, screen } from '@testing-library/react';

import { ResultsSkeleton } from '../../components/skeleton';
import Loading from './loading';

test('keeps route loading inside the shared hero and main landmark', () => {
  const { container } = render(
    <Loading className="main route-loading" title="Loading series" />
  );

  expect(screen.getByRole('main')).toHaveClass('main', 'route-loading');
  expect(screen.getByRole('status')).toHaveTextContent('Loading series');
  expect(container.querySelector('.page-hero')).toBeInTheDocument();
  expect(
    container.querySelector('.movie-details.container')
  ).toBeInTheDocument();
});

test('reserves the route content area while a lazy page module loads', () => {
  render(
    <Loading className="main route-loading" title="Loading person">
      <ResultsSkeleton
        className="person-filmography-skeleton"
        label="Loading filmography"
      />
    </Loading>
  );

  const main = screen.getByRole('main');
  const filmography = screen.getByLabelText('Loading filmography');

  expect(main).toContainElement(filmography);
  expect(filmography.querySelectorAll('.skeleton-card')).toHaveLength(10);
});
