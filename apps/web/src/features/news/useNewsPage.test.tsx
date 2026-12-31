import { act, renderHook, waitFor } from '@testing-library/react';
import type { NewsResponse } from '@movie-explorer/contracts';

import getNews from './newsApi';
import useNewsPage from './useNewsPage';
import { clearRequestCaches } from '../../util/requestCache';

vi.mock('./newsApi', () => ({ default: vi.fn() }));

const response: NewsResponse = {
  articles: [],
  page: 1,
  limit: 4,
  hasMore: false,
  status: 'empty',
};

beforeEach(() => {
  clearRequestCaches();
  vi.mocked(getNews).mockResolvedValue(response);
});

afterEach(() => {
  vi.mocked(getNews).mockReset();
});

test('does not request News when the global setting is disabled', async () => {
  const { result } = renderHook(() => useNewsPage('en-US', 1, 4, false));

  await waitFor(() => expect(result.current.state.status).toBe('disabled'));
  expect(getNews).not.toHaveBeenCalled();
});

test('aborts the pending News request immediately when News is disabled', async () => {
  let pendingSignal: AbortSignal | undefined;
  vi.mocked(getNews).mockImplementationOnce(
    (_page, _limit, signal) =>
      new Promise((_resolve, reject) => {
        pendingSignal = signal;
        signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })
  );
  const { rerender } = renderHook(
    ({ enabled }) => useNewsPage('en-US', 1, 4, enabled),
    { initialProps: { enabled: true } }
  );

  await waitFor(() => expect(pendingSignal).toBeDefined());
  rerender({ enabled: false });

  expect(pendingSignal?.aborted).toBe(true);
  expect(getNews).toHaveBeenCalledTimes(1);
});

test('loads the selected language and retries a failed request', async () => {
  vi.mocked(getNews)
    .mockRejectedValueOnce(new Error('temporary error'))
    .mockResolvedValueOnce(response);
  const { result } = renderHook(() => useNewsPage('hu-HU', 1, 4, true));

  await waitFor(() => expect(result.current.state.status).toBe('error'));
  expect(getNews).toHaveBeenCalledWith(1, 4, expect.any(AbortSignal), false);

  act(() => result.current.retry());
  await waitFor(() => expect(result.current.state.status).toBe('success'));
  expect(result.current.state).toMatchObject({
    status: 'success',
    language: 'hu-HU',
  });
});

test('uses separate browser cache entries for image-only homepage results', async () => {
  const { rerender } = renderHook(
    ({ imageOnly }) => useNewsPage('en-US', 1, 12, true, imageOnly),
    { initialProps: { imageOnly: false } }
  );

  await waitFor(() => expect(getNews).toHaveBeenCalledTimes(1));
  rerender({ imageOnly: true });
  await waitFor(() => expect(getNews).toHaveBeenCalledTimes(2));

  expect(getNews).toHaveBeenNthCalledWith(
    1,
    1,
    12,
    expect.any(AbortSignal),
    false
  );
  expect(getNews).toHaveBeenNthCalledWith(
    2,
    1,
    12,
    expect.any(AbortSignal),
    true
  );
});
