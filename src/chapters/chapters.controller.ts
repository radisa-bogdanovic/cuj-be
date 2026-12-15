import { Body, Controller, Param, Post, Req, UseGuards, NotFoundException, ForbiddenException, Patch, Delete, BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { Repository } from 'typeorm';
import { SupabaseAuthGuard, type AuthenticatedRequest } from '../common/supabase-auth.guard.js';
import { Chapter } from './entities/chapter.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { R2Service } from '../common/r2.service.js';
import { UploadUrlDto } from '../common/dto/upload-url.dto.js';
import { UpdateChapterDto } from './dto/update-chapter.dto.js';
import { CreateChapterDto } from './dto/create-chapter.dto.js';
import { BulkCreateChaptersDto } from './dto/bulk-create-chapters.dto.js';

@ApiTags('chapters')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('books/:bookId/chapters')
export class ChaptersController {
  constructor(
    @InjectRepository(Chapter) private readonly chapters: Repository<Chapter>,
    @InjectRepository(Book) private readonly books: Repository<Book>,
    private readonly r2: R2Service,
  ) {}

  @Post('upload-url')
  @ApiBody({ type: UploadUrlDto })
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getAudioUploadUrl(
    @Param('bookId') bookId: string,
    @Body() body: UploadUrlDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (body.folder !== 'audio') throw new BadRequestException('Upload folder must be audio');
    if (body.fileName.includes('..') || body.fileName.includes('/') || body.fileName.includes('\\')) {
      throw new BadRequestException('Invalid upload filename');
    }
    if (!/^audio\/(mpeg|mp4|aac|ogg|wav|webm)$/.test(body.contentType)) throw new BadRequestException('Unsupported audio type');
    if (!(await this.books.existsBy({ id: bookId }))) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(bookId, request.user.id))) throw new ForbiddenException('Only the book owner can upload audio');
    if (!this.r2.isConfigured()) throw new BadRequestException('R2 is not configured; set R2 credentials first');
    return this.r2.getSignedBookAudioUploadUrl(bookId, body.contentType, body.fileName);
  }

  /**
   * Skupni upis epizoda (uvoz podkasta): preskače epizode čija audio putanja
   * već postoji kod ove knjige i novima dodeljuje redne brojeve iza najvećeg
   * postojećeg — idempotentno i kad se isti paket pošalje ponovo.
   */
  @Post('bulk')
  @ApiBody({ type: BulkCreateChaptersDto })
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async createBulk(
    @Param('bookId') bookId: string,
    @Body() body: BulkCreateChaptersDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const book = await this.books.findOneBy({ id: bookId });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(bookId, request.user.id))) throw new ForbiddenException('Only the book owner can add chapters');
    for (const dto of body.chapters) {
      if (!dto.title.trim()) throw new BadRequestException('Chapter title cannot be empty');
      if (dto.audioPath.startsWith('audio/') && !dto.audioPath.startsWith(`audio/${bookId}/`)) {
        throw new BadRequestException('Audio files must be stored under this book ID');
      }
      if (dto.audioPath.startsWith('audio/') && !this.r2.isConfigured()) throw new BadRequestException('R2 is not configured');
      if (!/^https?:\/\//i.test(dto.audioPath) && !/^(audio|covers)\/[a-zA-Z0-9._/-]+$/.test(dto.audioPath)) {
        throw new BadRequestException('audioPath must be an HTTP URL or an R2 object key');
      }
    }
    const existing = await this.chapters.find({
      where: { bookId },
      select: { audioPath: true, orderIndex: true },
    });
    const knownPaths = new Set(existing.map((c) => c.audioPath));
    let nextIndex = existing.reduce((max, c) => Math.max(max, c.orderIndex + 1), 0);
    const rows: { bookId: string; title: string; audioPath: string; durationSeconds: number; orderIndex: number }[] = [];
    for (const dto of body.chapters) {
      if (knownPaths.has(dto.audioPath)) continue;
      knownPaths.add(dto.audioPath);
      rows.push({
        bookId,
        title: dto.title,
        audioPath: dto.audioPath,
        durationSeconds: dto.durationSeconds ?? 0,
        orderIndex: nextIndex++,
      });
    }
    if (rows.length > 0) {
      await this.chapters
        .createQueryBuilder()
        .insert()
        .into(Chapter)
        .values(rows)
        .orIgnore()
        .execute();
    }
    return { inserted: rows.length, skipped: body.chapters.length - rows.length, nextIndex };
  }

  @Post()
  @ApiBody({ type: CreateChapterDto })
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async create(
    @Param('bookId') bookId: string,
    @Body() dto: CreateChapterDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const book = await this.books.findOneBy({ id: bookId });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(bookId, request.user.id))) throw new ForbiddenException('Only the book owner can add chapters');
    if (!dto.title.trim()) throw new BadRequestException('Chapter title cannot be empty');
    if (dto.audioPath.startsWith('audio/') && !dto.audioPath.startsWith(`audio/${bookId}/`)) {
      throw new BadRequestException('Audio files must be stored under this book ID');
    }
    if (dto.audioPath.startsWith('audio/') && !this.r2.isConfigured()) throw new BadRequestException('R2 is not configured');
    if (dto.audioPath.startsWith('audio/') && !(await this.r2.fileExists(dto.audioPath))) {
      throw new NotFoundException('Audio file was not found in R2');
    }
    if (!/^https?:\/\//i.test(dto.audioPath) && !/^(audio|covers)\/[a-zA-Z0-9._/-]+$/.test(dto.audioPath)) {
      throw new BadRequestException('audioPath must be an HTTP URL or an R2 object key');
    }
    const chapter = this.chapters.create({
      bookId,
      title: dto.title,
      audioPath: dto.audioPath,
      durationSeconds: dto.durationSeconds ?? 0,
      orderIndex: dto.orderIndex ?? 0,
    });
    const saved = await this.chapters.save(chapter);
    return {
      id: saved.id, bookId: saved.bookId, title: saved.title, audioPath: saved.audioPath,
      audioUrl: /^https?:\/\//i.test(saved.audioPath) ? saved.audioPath : this.r2.publicUrlFor(saved.audioPath),
      durationSeconds: saved.durationSeconds, orderIndex: saved.orderIndex, publishedAt: saved.publishedAt,
    };
  }

  @Patch(':chapterId')
  @ApiBody({ type: UpdateChapterDto })
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async update(
    @Param('bookId') bookId: string,
    @Param('chapterId', new ParseUUIDPipe()) chapterId: string,
    @Body() dto: UpdateChapterDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!Object.values(dto).some((value) => value !== undefined)) throw new BadRequestException('Provide at least one chapter field to update');
    if (dto.audioPath && /^https?:\/\//i.test(dto.audioPath) && !/^https:\/\//i.test(dto.audioPath)) {
      throw new BadRequestException('Audio URLs must use HTTPS');
    }
    if (dto.title !== undefined && !dto.title.trim()) throw new BadRequestException('Chapter title cannot be empty');
    if (dto.audioPath !== undefined && !/^https?:\/\//i.test(dto.audioPath) && !/^(audio|covers)\/[a-zA-Z0-9._/-]+$/.test(dto.audioPath)) {
      throw new BadRequestException('audioPath must be an HTTP URL or an R2 object key');
    }
    const book = await this.books.findOneBy({ id: bookId });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(bookId, request.user.id))) throw new ForbiddenException('Only the book owner can edit chapters');
    if (dto.audioPath && !/^https?:\/\//i.test(dto.audioPath) && !/^(audio|covers)\/[a-zA-Z0-9._/-]+$/.test(dto.audioPath)) {
      throw new BadRequestException('audioPath must be an HTTP URL or an R2 object key');
    }
    if (dto.audioPath?.startsWith('audio/') && !dto.audioPath.startsWith(`audio/${bookId}/`)) {
      throw new BadRequestException('Audio files must be stored under this book ID');
    }
    if (dto.audioPath?.startsWith('audio/') && !this.r2.isConfigured()) throw new BadRequestException('R2 is not configured');
    if (dto.audioPath?.startsWith('audio/') && !(await this.r2.fileExists(dto.audioPath))) {
      throw new NotFoundException('Audio file was not found in R2');
    }
    const chapter = await this.chapters.findOneBy({ id: chapterId, bookId });
    if (!chapter) throw new NotFoundException('Chapter not found');
    Object.assign(chapter, {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.audioPath !== undefined ? { audioPath: dto.audioPath } : {}),
      ...(dto.durationSeconds !== undefined ? { durationSeconds: dto.durationSeconds } : {}),
      ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {}),
    });
    const saved = await this.chapters.save(chapter);
    return {
      id: saved.id, bookId: saved.bookId, title: saved.title, audioPath: saved.audioPath,
      audioUrl: /^https?:\/\//i.test(saved.audioPath) ? saved.audioPath : this.r2.publicUrlFor(saved.audioPath),
      durationSeconds: saved.durationSeconds, orderIndex: saved.orderIndex, publishedAt: saved.publishedAt,
    };
  }

  @Delete(':chapterId')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async remove(
    @Param('bookId') bookId: string,
    @Param('chapterId', new ParseUUIDPipe()) chapterId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const book = await this.books.findOneBy({ id: bookId });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(bookId, request.user.id))) throw new ForbiddenException('Only the book owner can delete chapters');
    const result = await this.chapters.delete({ id: chapterId, bookId });
    if (!result.affected) throw new NotFoundException('Chapter not found');
    return { deleted: true };
  }

  private async ownsBook(bookId: string, userId: string): Promise<boolean> {
    const result = await this.books.query(
      'SELECT 1 FROM public.book_owners WHERE book_id = $1 AND user_id = $2 LIMIT 1',
      [bookId, userId],
    );
    return result.length > 0;
  }
}
