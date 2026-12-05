import { ApiProperty } from '@nestjs/swagger';
import { Chapter } from '../entities/chapter.entity.js';

export class ChapterResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  audioPath: string;

  @ApiProperty()
  audioUrl: string;

  @ApiProperty()
  durationSeconds: number;

  @ApiProperty()
  orderIndex: number;

  @ApiProperty()
  bookId: string;

  constructor(chapter: Chapter) {
    this.id = chapter.id;
    this.title = chapter.title;
    this.audioPath = chapter.audioPath;
    this.audioUrl = chapter.audioPath;
    this.durationSeconds = chapter.durationSeconds;
    this.orderIndex = chapter.orderIndex;
    this.bookId = chapter.bookId;
  }
}
