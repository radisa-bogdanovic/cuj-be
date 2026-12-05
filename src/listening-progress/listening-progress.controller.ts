import { Body, Controller, Get, Post, Req, UseGuards, NotFoundException, Param, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { Repository } from 'typeorm';
import { SupabaseAuthGuard, type AuthenticatedRequest } from '../common/supabase-auth.guard.js';
import { UpdateProgressDto } from './dto/update-progress.dto.js';
import { ListeningProgress } from './entities/listening-progress.entity.js';
import { Book } from '../books/entities/book.entity.js';

@ApiTags('progress')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
  @Controller('progress')
export class ListeningProgressController {
  constructor(
    @InjectRepository(ListeningProgress) private readonly progress: Repository<ListeningProgress>,
    @InjectRepository(Book) private readonly books: Repository<Book>,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async findMine(@Req() request: AuthenticatedRequest) {
    const rows = await this.progress.findBy({ userId: request.user.id });
    return rows.map((row) => ({
      user_id: row.userId,
      book_id: row.bookId,
      chapter_idx: row.chapterIndex,
      position_sec: Number(row.positionSeconds),
      completed: row.completed,
      updated_at: row.updatedAt,
    }));
  }

  @Post(':bookId')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ type: UpdateProgressDto })
  async upsert(
    @Req() request: AuthenticatedRequest,
    @Param('bookId') bookId: string,
    @Body() dto: UpdateProgressDto,
  ) {
    const chapterIndex = dto.chapterIndex ?? 0;
    if (!(await this.books.existsBy({ id: bookId }))) throw new NotFoundException('Book not found');
    if (!Number.isInteger(chapterIndex) || chapterIndex < 0) throw new BadRequestException('chapterIndex must be a non-negative integer');
    if (!Number.isFinite(dto.currentTime) || dto.currentTime < 0) throw new BadRequestException('currentTime must be a non-negative number');
    const existing = await this.progress.findOneBy({ userId: request.user.id, bookId });
    await this.progress.upsert({
      userId: request.user.id,
      bookId,
      chapterIndex,
      positionSeconds: String(dto.currentTime),
      completed: Boolean(existing?.completed || dto.completed),
      updatedAt: new Date(),
    }, ['userId', 'bookId']);
    return {
      user_id: request.user.id,
      book_id: bookId,
      chapter_idx: chapterIndex,
      position_sec: dto.currentTime,
      completed: Boolean(existing?.completed || dto.completed),
      updated_at: new Date().toISOString(),
    };
  }
}
