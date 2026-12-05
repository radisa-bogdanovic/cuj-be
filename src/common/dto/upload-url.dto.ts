import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Matches, MaxLength } from 'class-validator';

export class UploadUrlDto {
  @ApiProperty({ enum: ['audio', 'covers'] })
  @IsIn(['audio', 'covers'])
  folder: 'audio' | 'covers';

  @ApiProperty()
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]+$/)
  @MaxLength(200)
  fileName: string;

  @ApiProperty()
  @IsString()
  @Matches(/^(audio\/(mpeg|mp4|aac|ogg|wav|webm)|image\/(jpeg|png|webp|avif))$/)
  @MaxLength(120)
  contentType: string;
}
