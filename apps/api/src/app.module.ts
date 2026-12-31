import { Module } from '@nestjs/common';

import { SeriesModule } from './series/series.module';
import { MoviesModule } from './movies/movies.module';

import { APP_FILTER } from '@nestjs/core';

import { HttpErrorFilter } from './http-error.filter';
import { DiscoveryModule } from './discovery/discovery.module';
import { HealthController } from './health.controller';
import { NewsModule } from './news/news.module';

@Module({
  imports: [MoviesModule, SeriesModule, DiscoveryModule, NewsModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: HttpErrorFilter }],
})
export class AppModule {}
