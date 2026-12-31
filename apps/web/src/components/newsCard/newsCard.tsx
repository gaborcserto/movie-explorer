import { useState } from 'react';
import type { NewsArticle } from '@movie-explorer/contracts';
import { useTranslation } from 'react-i18next';

import { i18n } from '../../i18n';
import './newsCard.scss';

export interface NewsCardProps {
  article: NewsArticle;
  showSummary?: boolean;
  headingLevel?: 2 | 3 | 4;
}

const headingTags = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

export default function NewsCard({
  article,
  showSummary = false,
  headingLevel = 3,
}: NewsCardProps) {
  const { t } = useTranslation();
  const [imageFailed, setImageFailed] = useState(false);
  const [placeholderFailed, setPlaceholderFailed] = useState(false);
  const { imageUrl: articleImageUrl, publisherPlaceholderUrl } = article;
  const Heading = headingTags[headingLevel];
  const showPublisherPlaceholder =
    (!articleImageUrl || imageFailed) &&
    Boolean(publisherPlaceholderUrl) &&
    !placeholderFailed;
  let imageUrl = articleImageUrl;

  if (showPublisherPlaceholder) {
    imageUrl = publisherPlaceholderUrl ?? null;
  } else if (imageFailed) {
    imageUrl = null;
  }
  const hasImageFrame = Boolean(articleImageUrl || publisherPlaceholderUrl);
  const publishedDate = article.publishedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(article.publishedAt)
      )
    : null;

  return (
    <article
      className={`news-card${hasImageFrame ? '' : ' news-card--text-only'}`}
    >
      {hasImageFrame && (
        <div className="news-card__image-frame">
          {imageUrl ? (
            <img
              className={
                showPublisherPlaceholder
                  ? 'news-card__image news-card__publisher-placeholder'
                  : 'news-card__image'
              }
              src={imageUrl}
              alt=""
              aria-hidden={showPublisherPlaceholder || undefined}
              loading="lazy"
              onError={() => {
                if (showPublisherPlaceholder) {
                  setPlaceholderFailed(true);
                } else {
                  setImageFailed(true);
                }
              }}
            />
          ) : (
            <span className="news-card__placeholder" aria-hidden="true" />
          )}
        </div>
      )}
      <p className="news-card__metadata">
        <span className="news-card__source">{article.sourceName}</span>
        {publishedDate && (
          <span className="news-card__date">{publishedDate}</span>
        )}
      </p>
      <Heading className="news-card__title">
        <a href={article.url} target="_blank" rel="noopener noreferrer">
          {article.title}
          <span className="visually-hidden">{t('news.opensNewTab')}</span>
        </a>
      </Heading>
      {showSummary && article.summary && (
        <p className="news-card__summary">{article.summary}</p>
      )}
    </article>
  );
}
