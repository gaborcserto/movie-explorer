import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { NewsResponse } from '@movie-explorer/contracts';

import { NewsQuery } from './news-query.dto';
import { NewsResponseDto } from './news-response.dto';
import { NewsService } from './news.service';

@ApiTags('News')
@ApiBadRequestResponse({
  description: 'Unsupported language or invalid pagination',
})
@ApiBadGatewayResponse({
  description: 'All configured news sources are unavailable',
})
@Controller('api/v1/news')
export class NewsController {
  constructor(private readonly service: NewsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Get the latest movie and series news in the selected application language',
    description:
      'A 200 response may have status "partial" when one or more sources failed; articles from available sources are still returned. imageOnly selects image-bearing articles before pagination.',
  })
  @ApiOkResponse({ type: NewsResponseDto })
  find(@Query() query: NewsQuery): Promise<NewsResponse> {
    return this.service.find(
      query.language,
      query.page,
      query.limit,
      query.imageOnly === 'true',
    );
  }
}
