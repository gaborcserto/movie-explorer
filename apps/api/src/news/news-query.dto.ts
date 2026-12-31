import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { ContentLanguage } from '@movie-explorer/contracts';

export class NewsQuery {
  @ApiPropertyOptional({ enum: ['en-US', 'hu-HU'], default: 'en-US' })
  @IsOptional()
  @IsIn(['en-US', 'hu-HU'])
  language: ContentLanguage = 'en-US';

  @ApiPropertyOptional({ minimum: 1, maximum: 500, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 500, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 20;

  @ApiPropertyOptional({ enum: ['true', 'false'], default: 'false' })
  @IsOptional()
  @IsIn(['true', 'false'])
  imageOnly?: 'true' | 'false';
}
