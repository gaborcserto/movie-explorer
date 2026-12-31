import { Module } from '@nestjs/common';

import { NewsController } from './news.controller';
import { NewsFeedClient } from './news-feed.client';
import { NewsService } from './news.service';

@Module({
  controllers: [NewsController],
  providers: [NewsFeedClient, NewsService],
})
export class NewsModule {}
