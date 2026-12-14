import { IsString, IsOptional, MaxLength, IsNumber, Min, IsIn, IsBoolean, Matches, IsUrl } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBookDto {
  @ApiPropertyOptional({ example: 'audiobook', enum: ['audiobook', 'podcast'] })
  @IsOptional()
  @IsIn(['audiobook', 'podcast'])
  kind?: string;

  @ApiPropertyOptional({ example: 'necista-krv' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  id?: string;

  @ApiPropertyOptional({ description: 'Cover URL or R2 key' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @IsUrl({ require_protocol: true }, { message: 'coverImageUrl must be an absolute URL' })
  coverImageUrl?: string;

  @ApiProperty({ example: 'The Great Gatsby' })
  @IsString()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional({ example: 'A classic novel...' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'F. Scott Fitzgerald' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  authorName?: string;

  @ApiPropertyOptional({ example: 'John Doe' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narratorName?: string;

  @ApiPropertyOptional({ example: 'roman' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  genre?: string;

  @ApiPropertyOptional({ example: 'sport', description: 'Kategorija podcasta; null briše kategoriju' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string | null;

  @ApiPropertyOptional({ example: 'strani', enum: ['domaci', 'strani'], description: 'Poreklo podkasta' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  origin?: string | null;

  @ApiPropertyOptional({ example: 'de', description: 'Jezik sadržaja (ISO kod). Frontend normalizuje (de-DE → de).' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string | null;

  @ApiPropertyOptional({ description: 'RSS adresa podkasta za online sync' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  feedUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  sourceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  license?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  published?: boolean;
}
