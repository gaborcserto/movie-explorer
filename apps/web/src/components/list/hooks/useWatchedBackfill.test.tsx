import { renderHook } from '@testing-library/react';

import useWatchedBackfill, {
  MAX_WATCHED_BACKFILL_PAGES,
} from './useWatchedBackfill';

test('requests the next page while the shortfall lasts', () => {
  const loadMore = vi.fn();

  renderHook(() =>
    useWatchedBackfill({ needsMore: true, progressKey: '1:2', loadMore })
  );

  expect(loadMore).toHaveBeenCalledTimes(1);
});

test('stops after the bound so a long watched history cannot crawl pages', () => {
  const loadMore = vi.fn();
  const { rerender } = renderHook(
    ({ progressKey }: { progressKey: string }) =>
      useWatchedBackfill({ needsMore: true, progressKey, loadMore }),
    { initialProps: { progressKey: '1:0' } }
  );

  for (let page = 2; page <= 10; page += 1) {
    rerender({ progressKey: `${page}:0` });
  }

  expect(loadMore).toHaveBeenCalledTimes(MAX_WATCHED_BACKFILL_PAGES);
});

test('does not fetch again for the same landed page', () => {
  const loadMore = vi.fn();
  const { rerender } = renderHook(
    ({ progressKey }: { progressKey: string }) =>
      useWatchedBackfill({ needsMore: true, progressKey, loadMore }),
    { initialProps: { progressKey: '1:0' } }
  );

  rerender({ progressKey: '1:0' });

  expect(loadMore).toHaveBeenCalledTimes(1);
});

test('resets the bound once the shortfall is satisfied', () => {
  const loadMore = vi.fn();
  const { rerender } = renderHook(
    ({ needsMore, progressKey }: { needsMore: boolean; progressKey: string }) =>
      useWatchedBackfill({ needsMore, progressKey, loadMore }),
    { initialProps: { needsMore: true, progressKey: '1:0' } }
  );

  for (let page = 2; page <= 4; page += 1) {
    rerender({ needsMore: true, progressKey: `${page}:0` });
  }
  rerender({ needsMore: false, progressKey: '4:12' });
  rerender({ needsMore: true, progressKey: '5:0' });

  expect(loadMore).toHaveBeenCalledTimes(MAX_WATCHED_BACKFILL_PAGES + 1);
});
