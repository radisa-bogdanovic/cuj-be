import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';

export class SetCoverDto {
  @ApiProperty({ example: 'covers/book-slug/cover.webp' })
  @IsString()
  @Matches(/^covers\/[a-z0-9-]+\/[a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+$/)
  @MaxLength(255)
  key: string;
}
