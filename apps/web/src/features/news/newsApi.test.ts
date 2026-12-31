import { requestValid } from '../../util/apiTransport';
import getNews from './newsApi';

vi.mock('../../util/apiTransport', () => ({
  apiBaseUrl: 'https://api.example',
  requestValid: vi.fn(),
}));

test('asks the API for image-bearing articles before homepage pagination', () => {
  const { signal } = new AbortController();

  getNews(1, 12, signal, true);

  expect(requestValid).toHaveBeenCalledWith(
    'https://api.example/api/v1/news?page=1&limit=12&imageOnly=true',
    expect.any(Function),
    { signal }
  );
});
