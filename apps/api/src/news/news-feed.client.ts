import { Injectable } from '@nestjs/common';

import type { NewsArticle } from '@movie-explorer/contracts';

import { InvalidNewsFeedError, parseNewsFeed } from './news-feed.parser';
import type { NewsSource } from './news-sources';

const REQUEST_TIMEOUT_MS = 8_000;
const MAX_FEED_BYTES = 1024 * 1024;
const REDIRECT_LIMIT = 3;

export class NewsFeedRequestError extends Error {}

async function discardResponse(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

async function readBoundedBody(response: Response): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get('content-length'));

  if (Number.isFinite(declaredLength) && declaredLength > MAX_FEED_BYTES) {
    throw new NewsFeedRequestError('Feed response too large');
  }

  if (!response.body) {
    return new Uint8Array();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;
    total += value.byteLength;
    if (total > MAX_FEED_BYTES) {
      await reader.cancel();
      throw new NewsFeedRequestError('Feed response too large');
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
}

@Injectable()
export class NewsFeedClient {
  async retrieve(source: NewsSource): Promise<NewsArticle[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const initialUrl = new URL(source.feedUrl);

    try {
      let url = initialUrl;

      for (let redirect = 0; redirect <= REDIRECT_LIMIT; redirect += 1) {
        const response = await fetch(url, {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            accept:
              'application/rss+xml, application/atom+xml, application/xml, text/xml',
          },
        });

        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');

          if (!location || redirect === REDIRECT_LIMIT) {
            await discardResponse(response);
            throw new NewsFeedRequestError('Invalid redirect');
          }
          const nextUrl = new URL(location, url);

          if (
            nextUrl.protocol !== 'https:' ||
            nextUrl.hostname !== initialUrl.hostname ||
            nextUrl.username ||
            nextUrl.password
          ) {
            await discardResponse(response);
            throw new NewsFeedRequestError('Redirect destination rejected');
          }
          await discardResponse(response);
          url = nextUrl;
          continue;
        }

        if (!response.ok) {
          await discardResponse(response);
          throw new NewsFeedRequestError(`Feed returned ${response.status}`);
        }

        const contentType =
          response.headers.get('content-type')?.toLowerCase() ?? '';

        if (!/xml|rss|atom/u.test(contentType)) {
          await discardResponse(response);
          throw new NewsFeedRequestError('Feed response was not XML');
        }

        return parseNewsFeed(await readBoundedBody(response), source);
      }

      throw new NewsFeedRequestError('Redirect limit exceeded');
    } catch (error) {
      if (
        error instanceof InvalidNewsFeedError ||
        error instanceof NewsFeedRequestError
      ) {
        throw error;
      }
      throw new NewsFeedRequestError(
        controller.signal.aborted
          ? 'Feed request timed out'
          : 'Feed request failed',
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
