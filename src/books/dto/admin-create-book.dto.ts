import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class AdminCreateBookDto {
  @ApiProperty({ example: 'necista-krv' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(120)
  id: string;

  @ApiProperty({ example: 'Nečista krv' })
  @IsString()
  @MaxLength(255)
  title: string;

  @ApiProperty({ example: 'Borisav Stanković' })
  @IsString()
  @MaxLength(255)
  author: string;

  @ApiProperty({ enum: ['roman', 'pripovetka', 'poezija', 'drama', 'bajka'] })
  @IsIn(['roman', 'pripovetka', 'poezija', 'drama', 'bajka'])
  genre: string;

  @ApiPropertyOptional({ example: 'audiobook', enum: ['audiobook', 'podcast'] })
  @IsOptional()
  @IsIn(['audiobook', 'podcast'])
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  narrator?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  coverImageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  sourceUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  license?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ example: 'sport', enum: ['vesti-drustvo', 'biznis-tehnologija', 'sport', 'kultura', 'humor', 'istorija', 'zdravlje', 'nauka', 'religija'] })
  @IsOptional()
  @IsIn(['vesti-drustvo', 'biznis-tehnologija', 'sport', 'kultura', 'humor', 'istorija', 'zdravlje', 'nauka', 'religija'])
  category?: string;

  @ApiPropertyOptional({ example: 'strani', enum: ['domaci', 'strani'] })
  @IsOptional()
  @IsIn(['domaci', 'strani'])
  origin?: string;

  @ApiPropertyOptional({ example: 'de', description: 'Jezik sadržaja (ISO kod, npr. de, fr, es, ru)' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  feedUrl?: string;
}
