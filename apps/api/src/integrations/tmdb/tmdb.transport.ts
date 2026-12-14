import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  Logger,
} from '@nestjs/common';

import {
  contentLanguage,
  contentRegion,
  localization,
} from '../../localization';
import { parseRetryAfter } from './retry-after';
import {
  copyFieldFor,
  fillMissingCopy,
  hasMissingCopy,
  supportsEnglishCopyFallback,
} from './tmdb-copy-fallback';
import { requireTmdbRecord, tmdbRecord } from './tmdb-record';
import type { TmdbConfig } from './tmdb.config';

// A private cause keeps recovery policy independent of public error wording.
export type TmdbFailure = 'invalid-response' | 'request-failed';

export function tmdbFailure(error: unknown): TmdbFailure | undefined {
  if (!(error instanceof BadGatewayException)) {
    return undefined;
  }

  const cause: unknown = error.cause;

  return cause === 'invalid-response' || cause === 'request-failed'
    ? cause
    : undefined;
}

// Appended and standalone media requests use the same explicit fallback union.
export function mediaLanguageQuery(language: string): Record<string, string> {
  const languages = [
    ...new Set([contentLanguage(language).split('-')[0], 'en', 'null']),
  ].join(',');

  return {
    include_image_language: languages,
    include_video_language: languages,
  };
}

/** Records a successful upstream body that could not be mapped. */
export function logInvalidResponse(
  logger: Pick<Logger, 'warn'>,
  operation: string,
): void {
  logger.warn({
    operation,
    failure: 'invalid-response',
    upstreamStatus: 200,
    applicationStatus: 502,
  });
}

export function invalidResponse(
  logger: Pick<Logger, 'warn'>,
  operation: string,
  message = 'Movie provider response was invalid',
): BadGatewayException {
  logInvalidResponse(logger, operation);

  return new BadGatewayException(message);
}

type TmdbRequestOptions = {
  path: string;
  query?: Record<string, string | undefined>;
  allowNotFound?: boolean;
  operation: string;
  timeoutMs?: number;
  validateBody: (body: unknown) => void;
};

// Integration-private HTTP mechanics; endpoint validation belongs to the provider.
export class TmdbTransport {
  constructor(
    private readonly config: TmdbConfig,
    private readonly logger: Pick<Logger, 'warn'>,
  ) {}

  async request({
    path,
    query = {},
    allowNotFound = false,
    operation,
    validateBody,
    timeoutMs,
  }: TmdbRequestOptions): Promise<unknown> {
    const language = query.language ?? contentLanguage(this.config.language);
    const url = this.buildUrl(path, query, language);
    const startedAt = Date.now();
    const budget = Math.min(
      timeoutMs ?? Infinity,
      this.config.requestTimeoutMs ?? 8000,
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), budget);
    let upstreamStatus: number | undefined;

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          accept: 'application/json',
          Authorization: `Bearer ${this.config.accessToken}`,
        },
      });
      upstreamStatus = response.status;
      controller.signal.throwIfAborted();
      if (response.status === 404 && allowNotFound) {
        this.logFailure(operation, 'not-found', 404, upstreamStatus);

        return undefined;
      }
      if (!response.ok) {
        throw this.upstreamError(response);
      }

      try {
        const body: unknown = await response.json();
        controller.signal.throwIfAborted();

        validateBody(body);
        clearTimeout(timer);

        if (language === 'hu-HU' && supportsEnglishCopyFallback(path)) {
          await this.fillEnglishCopy(
            body,
            path,
            operation,
            budget - (Date.now() - startedAt),
          );
        }

        return body;
      } catch {
        if (controller.signal.aborted) {
          throw controller.signal.reason;
        }

        throw new BadGatewayException('Movie provider response was invalid', {
          cause: 'invalid-response',
          description: 'Bad Gateway',
        });
      }
    } catch (error: unknown) {
      if (controller.signal.aborted) {
        this.logFailure(operation, 'timeout', 504, upstreamStatus);
        throw new GatewayTimeoutException('Movie provider request timed out');
      }
      if (error instanceof HttpException) {
        this.logFailure(
          operation,
          tmdbFailure(error) === 'invalid-response'
            ? 'invalid-response'
            : 'http',
          error.getStatus(),
          upstreamStatus,
        );
        throw error;
      }

      this.logFailure(operation, 'connection', 502, upstreamStatus);
      throw new BadGatewayException('Movie provider request failed', {
        cause: 'request-failed',
        description: 'Bad Gateway',
      });
    } finally {
      clearTimeout(timer);
      // Release unread error bodies as well as an interrupted JSON body read.
      controller.abort();
    }
  }

  // Successful appends stay a single request. Only an atomic transport/upstream
  // failure needs a profile-only fallback; there are no retry loops.
  async requestDetail(
    path: string,
    operation: string,
    query: Record<string, string>,
  ): Promise<unknown> {
    const options = {
      path,
      operation,
      allowNotFound: true,
      validateBody: requireTmdbRecord,
    };

    try {
      return await this.request({ ...options, query });
    } catch (error) {
      if (tmdbFailure(error) !== 'request-failed') {
        throw error;
      }

      return this.request(options);
    }
  }

  private buildUrl(
    path: string,
    query: Record<string, string | undefined>,
    language: string,
  ): URL {
    const url = new URL(`${this.config.apiBaseUrl}${path}`);
    const neutral =
      /\/(external_ids|watch\/providers)$/.test(path) ||
      /^\/person\/\d+\/images$/.test(path);

    if (!neutral) {
      url.searchParams.set('language', language);
    }

    if (this.config.region) {
      url.searchParams.set('region', contentRegion(this.config.region));
    }

    Object.entries(query).forEach(([key, value]) => {
      if (value) {
        url.searchParams.set(key, value);
      }
    });

    if (
      localization.getStore() &&
      (path === '/discover/movie' ||
        path === '/movie/upcoming' ||
        path === '/movie/now_playing')
    ) {
      url.searchParams.set('region', contentRegion());
    }

    if (
      language === 'hu-HU' &&
      (/\/images$/.test(path) || query.append_to_response?.includes('images'))
    ) {
      url.searchParams.set('include_image_language', 'hu,en,null');
    }

    return url;
  }

  private upstreamError(response: Response): HttpException {
    if (response.status === 429) {
      const retryAfter = parseRetryAfter(response.headers.get('Retry-After'));

      return new HttpException(
        {
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'Movie provider rate limit reached',
          ...(retryAfter !== undefined && { retryAfter }),
        },
        429,
      );
    }

    return new BadGatewayException('Movie provider request failed', {
      cause: 'request-failed',
      description: 'Bad Gateway',
    });
  }

  private async fillEnglishCopy(
    body: unknown,
    path: string,
    operation: string,
    remainingMs: number,
  ): Promise<void> {
    const record = tmdbRecord(body);
    const copyField = copyFieldFor(path);

    if (!record || remainingMs <= 0 || !hasMissingCopy(record, copyField)) {
      return;
    }

    try {
      const english = tmdbRecord(
        await this.request({
          path,
          query: { language: 'en-US' },
          operation: `${operation}-fallback`,
          allowNotFound: true,
          timeoutMs: remainingMs,
          validateBody: (value) => {
            if (!tmdbRecord(value)) {
              throw new Error('Invalid English fallback response');
            }
          },
        }),
      );

      if (english && english.id === record.id) {
        fillMissingCopy(record, english, copyField);
      }
    } catch {
      // Optional fallback failure must preserve valid localized details.
    }
  }

  private logFailure(
    operation: string,
    failure: string,
    applicationStatus: number,
    upstreamStatus?: number,
  ) {
    this.logger.warn({ operation, failure, upstreamStatus, applicationStatus });
  }
}
