import { IsNumber, Min, IsBoolean, IsOptional, IsInt } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProgressDto {
  @ApiProperty({ example: 45.5, description: 'Current playback position in seconds' })
  @IsNumber()
  @Min(0)
  currentTime: number;

  @ApiPropertyOptional({ example: false, description: 'Whether the chapter is completed' })
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @ApiPropertyOptional({ example: 1, description: 'Zero-based chapter index' })
  @IsOptional()
  @IsInt()
  @Min(0)
  chapterIndex?: number;

  @ApiPropertyOptional({ example: false, description: 'Whether playback has completed for the book' })
  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}
