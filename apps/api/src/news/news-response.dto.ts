import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { NewsArticle, NewsResponse } from '@movie-explorer/contracts';

export class NewsArticleDto implements NewsArticle {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional({ nullable: true })
  summary!: string | null;

  @ApiProperty({ format: 'uri' })
  url!: string;

  @ApiPropertyOptional({ format: 'uri', nullable: true })
  imageUrl!: string | null;

  @ApiProperty()
  sourceId!: string;

  @ApiProperty()
  sourceName!: string;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  publishedAt!: string | null;

  @ApiProperty({ enum: ['en-US', 'hu-HU'] })
  language!: NewsArticle['language'];

  @ApiProperty({ enum: ['movie', 'tv'], isArray: true })
  mediaTypes!: NewsArticle['mediaTypes'];
}

export class NewsResponseDto implements NewsResponse {
  @ApiProperty({ type: NewsArticleDto, isArray: true })
  articles!: NewsArticleDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  hasMore!: boolean;

  @ApiProperty({ enum: ['available', 'partial', 'empty'] })
  status!: NewsResponse['status'];
}
