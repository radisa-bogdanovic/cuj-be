import { ApiProperty } from '@nestjs/swagger';
import { ListeningProgress } from '../entities/listening-progress.entity.js';

export class ProgressResponseDto {
  @ApiProperty()
  chapterIndex: number;

  @ApiProperty()
  completed: boolean;

  @ApiProperty()
  positionSeconds: number;

  @ApiProperty()
  userId: string;

  @ApiProperty()
  bookId: string;

  @ApiProperty()
  @ApiProperty()
  updatedAt: Date;

  constructor(progress: ListeningProgress) {
    this.chapterIndex = progress.chapterIndex;
    this.completed = progress.completed;
    this.positionSeconds = Number(progress.positionSeconds);
    this.userId = progress.userId;
    this.bookId = progress.bookId;
    this.updatedAt = progress.updatedAt;
  }
}
