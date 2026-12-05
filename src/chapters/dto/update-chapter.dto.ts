import { PartialType } from '@nestjs/swagger';
import { CreateChapterDto } from './create-chapter.dto.js';
import { IsOptional, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateChapterDto extends PartialType(CreateChapterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
