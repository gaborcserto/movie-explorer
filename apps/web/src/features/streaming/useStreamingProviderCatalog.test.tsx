import { StrictMode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import type { StreamingProviderInfo } from '@movie-explorer/contracts';

import { getStreamingProviders } from '../../util/apiUtils';
import { useStreamingProviderCatalog } from './useStreamingProviderCatalog';

vi.mock('../../util/apiUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../util/apiUtils')>()),
  getStreamingProviders: vi.fn(),
}));

const providers: StreamingProviderInfo[] = [{ id: 8, name: 'Netflix' }];

beforeEach(() => {
  vi.mocked(getStreamingProviders).mockResolvedValue(providers);
});

describe('useStreamingProviderCatalog request lifecycle', () => {
  it('requests the regional catalog once for every consumer on the page', async () => {
    const first = renderHook(() => useStreamingProviderCatalog());
    const second = renderHook(() => useStreamingProviderCatalog());

    await waitFor(() =>
      expect(first.result.current.state.status).toBe('success')
    );
    await waitFor(() =>
      expect(second.result.current.state.status).toBe('success')
    );
    expect(getStreamingProviders).toHaveBeenCalledTimes(1);
  });

  it('reuses the fresh catalog when a consumer mounts again, such as reopening the drawer', async () => {
    const first = renderHook(() => useStreamingProviderCatalog());
    await waitFor(() =>
      expect(first.result.current.state.status).toBe('success')
    );
    first.unmount();

    const reopened = renderHook(() => useStreamingProviderCatalog());

    expect(reopened.result.current.state).toEqual({
      status: 'success',
      providers,
    });
    await waitFor(() => expect(getStreamingProviders).toHaveBeenCalledTimes(1));
  });

  it('keeps React Strict Mode to one applied result, with the first run cancelled', async () => {
    const { result } = renderHook(() => useStreamingProviderCatalog(), {
      wrapper: StrictMode,
    });

    await waitFor(() => expect(result.current.state.status).toBe('success'));
    // Strict Mode repeats the mount effect once; its first run is cancelled before it applies.
    expect(getStreamingProviders).toHaveBeenCalledTimes(2);
    const [cancelled, applied] = vi
      .mocked(getStreamingProviders)
      .mock.calls.map(([, signal]) => signal?.aborted);
    expect(cancelled).toBe(true);
    expect(applied).toBe(false);
  });

  it('retries after a failed catalog request instead of reusing the failure', async () => {
    vi.mocked(getStreamingProviders)
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValue(providers);
    const { result } = renderHook(() => useStreamingProviderCatalog());

    await waitFor(() => expect(result.current.state.status).toBe('error'));
    result.current.retry();

    await waitFor(() => expect(result.current.state.status).toBe('success'));
    expect(getStreamingProviders).toHaveBeenCalledTimes(2);
  });
});
