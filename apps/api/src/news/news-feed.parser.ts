import { createHash } from 'node:crypto';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { NewsArticle } from '@movie-explorer/contracts';

import { classifyNewsArticle } from './news-classifier';
import type { NewsSource } from './news-sources';

const MAX_FEED_BYTES = 1024 * 1024;
const MAX_FEED_ITEMS = 100;
const SUMMARY_LENGTH = 280;
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: true,
  processEntities: true,
  removeNSPrefix: false,
});

export class InvalidNewsFeedError extends Error {}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function entries(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function text(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }

  const object = record(value);
  const valueText = object?.['#text'];

  return typeof valueText === 'string' ? valueText : null;
}

function field(
  item: Record<string, unknown>,
  ...names: string[]
): string | null {
  for (const name of names) {
    const value = text(item[name]);

    if (value) {
      return value;
    }
  }

  return null;
}

function plainText(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const decoded = value.replace(
    /&(#x[\da-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos|nbsp);/giu,
    (entity, reference: string) => {
      if (reference === 'amp') return '&';
      if (reference === 'lt') return '<';
      if (reference === 'gt') return '>';
      if (reference === 'quot') return '"';
      if (reference === 'apos') return "'";
      if (reference === 'nbsp') return ' ';
      const codePoint = reference.startsWith('#x')
        ? Number.parseInt(reference.slice(2), 16)
        : Number.parseInt(reference.slice(1), 10);

      return Number.isSafeInteger(codePoint) &&
        codePoint > 0 &&
        codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : entity;
    },
  );
  const normalized = decoded
    .replace(
      /<\s*(script|style|iframe|object|embed|video|audio|svg)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/giu,
      ' ',
    )
    .replace(/<[^>]*>/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

  return normalized || null;
}

function summaryWithoutTitle(
  summary: string | null,
  title: string,
): string | null {
  if (
    !summary ||
    !summary.toLocaleLowerCase().startsWith(title.toLocaleLowerCase())
  ) {
    return summary;
  }

  const trimmed = summary
    .slice(title.length)
    .replace(/^[\s:;,.!?—–-]+/u, '')
    .trim();

  return trimmed || null;
}

function truncatedSummary(summary: string | null): string | null {
  if (!summary || summary.length <= SUMMARY_LENGTH) {
    return summary;
  }

  const excerpt = summary.slice(0, SUMMARY_LENGTH - 1);
  const boundary = excerpt.lastIndexOf(' ');
  const cleanExcerpt =
    boundary >= SUMMARY_LENGTH - 40 ? excerpt.slice(0, boundary) : excerpt;

  return `${cleanExcerpt.trimEnd()}…`;
}

function safeUrl(value: string | null, base: string): string | null {
  if (!value || /[\s\\\p{Cc}]/u.test(value)) {
    return null;
  }

  try {
    const url = new URL(value, base);

    if (url.protocol !== 'https:' || url.username || url.password) {
      return null;
    }

    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid)$/iu.test(key)) {
        url.searchParams.delete(key);
      }
    }

    url.hash = '';

    return url.href;
  } catch {
    return null;
  }
}

function imageUrl(
  item: Record<string, unknown>,
  source: NewsSource,
): string | null {
  const candidates: string[] = [];

  for (const key of ['enclosure', 'media:content', 'media:thumbnail']) {
    for (const entry of entries(item[key])) {
      const metadata = record(entry);
      const url = metadata?.['@_url'];
      const type = metadata?.['@_type'];
      const medium = metadata?.['@_medium'];
      const isImage =
        medium === 'image' ||
        (typeof type === 'string' && type.toLowerCase().startsWith('image/')) ||
        (typeof url === 'string' &&
          /\.(avif|gif|jpe?g|png|webp)(?:[?#]|$)/iu.test(url));

      if (typeof url === 'string' && isImage) {
        candidates.push(url);
      }
    }
  }

  for (const entry of entries(item.imageLinks)) {
    if (typeof entry === 'string') {
      candidates.push(entry);
    }
  }

  const description = field(item, 'content:encoded', 'description', 'summary');

  if (description) {
    candidates.push(
      ...[
        ...description.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/giu),
      ].map((match) => match[1] ?? ''),
    );
  }

  for (const candidate of candidates) {
    const url = safeUrl(candidate, source.feedUrl);

    if (url) {
      const hostname = new URL(url).hostname.toLowerCase();

      if (
        source.imageHosts.some(
          (host) => hostname === host || hostname.endsWith(`.${host}`),
        )
      ) {
        return url;
      }
    }
  }

  return null;
}

function categoryValues(item: Record<string, unknown>): string[] {
  return ['category', 'media:category']
    .flatMap((key) => entries(item[key]))
    .flatMap((entry) => {
      if (typeof entry === 'string') {
        return [entry];
      }

      const category = record(entry);
      const value = category?.['#text'] ?? category?.['@_term'];

      return typeof value === 'string' ? [value] : [];
    });
}

function publishedAt(item: Record<string, unknown>): string | null {
  const raw = field(item, 'pubDate', 'published', 'updated', 'dc:date', 'date');

  if (!raw) {
    return null;
  }

  const timestamp = Date.parse(raw);

  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function normalizeArticle(
  itemValue: unknown,
  source: NewsSource,
): NewsArticle | null {
  const item = record(itemValue);

  if (!item) {
    return null;
  }

  const title = plainText(field(item, 'title'));
  const urlCandidate =
    field(item, 'link') ??
    entries(item.link)
      .map((entry) => record(entry)?.['@_href'])
      .find((entry) => typeof entry === 'string');
  const url = safeUrl(
    typeof urlCandidate === 'string' ? urlCandidate : null,
    source.feedUrl,
  );

  if (!title || !url || title.length > 500) {
    return null;
  }

  const categories = categoryValues(item);
  const mediaTypes = classifyNewsArticle(source, url, categories);

  if (!mediaTypes) {
    return null;
  }

  const summary = truncatedSummary(
    summaryWithoutTitle(
      plainText(field(item, 'content:encoded', 'description', 'summary')),
      title,
    ),
  );
  const identity = field(item, 'guid', 'id') ?? url;

  return {
    id: createHash('sha256')
      .update(`${source.id}\n${identity}`)
      .digest('hex')
      .slice(0, 24),
    title,
    summary,
    url,
    imageUrl: imageUrl(item, source),
    ...(source.publisherPlaceholderUrl
      ? { publisherPlaceholderUrl: source.publisherPlaceholderUrl }
      : {}),
    sourceId: source.id,
    sourceName: source.name,
    publishedAt: publishedAt(item),
    language: source.language,
    mediaTypes,
  };
}

function feedItems(document: Record<string, unknown>): unknown[] {
  const rss = record(document.rss);
  const channel = record(rss?.channel);

  if (channel) {
    return entries(channel.item).slice(0, MAX_FEED_ITEMS);
  }

  const atom = record(document.feed);

  if (atom) {
    return entries(atom.entry)
      .slice(0, MAX_FEED_ITEMS)
      .map((entryValue) => {
        const entry = record(entryValue);
        const links = entries(entry?.link).map((link) => record(link));
        const link =
          links.find((candidate) => candidate?.['@_rel'] === 'alternate') ??
          links[0];
        const imageLinks = links
          .filter(
            (candidate) =>
              candidate?.['@_rel'] === 'enclosure' &&
              typeof candidate['@_href'] === 'string' &&
              typeof candidate['@_type'] === 'string' &&
              candidate['@_type'].startsWith('image/'),
          )
          .map((candidate) => candidate?.['@_href']);

        return entry
          ? {
              ...entry,
              link: link?.['@_href'],
              imageLinks,
              published: entry.published ?? entry.updated,
            }
          : entryValue;
      });
  }

  throw new InvalidNewsFeedError('Unsupported feed format');
}

export function parseNewsFeed(
  body: Uint8Array,
  source: NewsSource,
): NewsArticle[] {
  if (body.byteLength === 0 || body.byteLength > MAX_FEED_BYTES) {
    throw new InvalidNewsFeedError('Feed size outside the supported range');
  }

  const xml = new TextDecoder('utf-8', { fatal: true }).decode(body);

  if (/<!DOCTYPE|<!ENTITY/iu.test(xml) || XMLValidator.validate(xml) !== true) {
    throw new InvalidNewsFeedError('Malformed or prohibited XML');
  }

  let document: unknown;

  try {
    document = parser.parse(xml);
  } catch {
    throw new InvalidNewsFeedError('Malformed XML');
  }

  const root = record(document);

  if (!root) {
    throw new InvalidNewsFeedError('Invalid feed document');
  }

  const normalized = feedItems(root)
    .map((item) => normalizeArticle(item, source))
    .filter((article): article is NewsArticle => article !== null);
  const unique = new Map<string, NewsArticle>();

  for (const article of normalized.sort((first, second) => {
    if (first.publishedAt !== second.publishedAt) {
      if (first.publishedAt === null) return 1;
      if (second.publishedAt === null) return -1;

      return second.publishedAt.localeCompare(first.publishedAt);
    }

    return first.id.localeCompare(second.id);
  })) {
    if (!unique.has(article.url)) unique.set(article.url, article);
  }

  return [...unique.values()];
}
