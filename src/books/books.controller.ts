import {
  Body, Controller, Get, Param, Post, Patch, Delete, Query, Req, UseGuards,
  NotFoundException, ForbiddenException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from '@nestjs/swagger';
import { In, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { SupabaseAuthGuard, verifySupabaseAccessToken, type AuthenticatedRequest } from '../common/supabase-auth.guard.js';
import { AdminCreateBookDto } from './dto/admin-create-book.dto.js';
import { Book } from './entities/book.entity.js';
import type { Genre } from './entities/book.entity.js';
import { Chapter } from '../chapters/entities/chapter.entity.js';
import { R2Service } from '../common/r2.service.js';
import { UpdateBookDto } from './dto/update-book.dto.js';
import { UploadUrlDto } from '../common/dto/upload-url.dto.js';
import { SetCoverDto } from './dto/set-cover.dto.js';

@ApiTags('books')
@Controller('books')
export class BooksController {
  constructor(
    @InjectRepository(Book) private readonly books: Repository<Book>,
    @InjectRepository(Chapter) private readonly chapters: Repository<Chapter>,
    private readonly r2: R2Service,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'genre', required: false })
  async findAll(@Query('q') q?: string, @Query('genre') genre?: string) {
    const query = this.books.createQueryBuilder('book')
      .where('book.published = true')
      .orderBy('book.added_at', 'DESC')
      .addOrderBy('book.id', 'ASC');
    if (q?.trim()) {
      query.andWhere('(book.title ILIKE :term OR book.author ILIKE :term OR book.description ILIKE :term OR book.narrator ILIKE :term)', { term: `%${q.trim()}%` });
    }
    if (genre) query.andWhere('book.genre = :genre', { genre });
    const books = await query.getMany();
    if (!books.length) return [];
      const chapters = await this.chapters.find({ where: { bookId: In(books.map((book) => book.id)) }, order: { orderIndex: 'ASC' } });
    const visible = chapters.filter((chapter) => (!chapter.publishedAt || chapter.publishedAt <= new Date()) && books.some((book) => book.id === chapter.bookId && book.published));
    const byBook = new Map<string, Chapter[]>();
    for (const chapter of visible) byBook.set(chapter.bookId, [...(byBook.get(chapter.bookId) ?? []), chapter]);
    return Promise.all(books.map((book) => toAngularBook(this.books.create({
      id: book.id, kind: book.kind, title: book.title, author: book.author, year: book.year,
      genre: book.genre, category: book.category ?? null, origin: book.origin ?? null, language: book.language ?? null, feedUrl: book.feedUrl ?? null, narrator: book.narrator, description: book.description, coverUrl: book.coverUrl,
      sourceUrl: book.sourceUrl, license: book.license, rating: book.rating, ratingCount: book.ratingCount, plays: book.plays,
      addedAt: book.addedAt, published: book.published, chapters: byBook.get(book.id) ?? [],
    }), this.r2)));
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const book = await this.books.findOne({ where: { id, published: true } });
    if (!book) throw new NotFoundException('Book not found');
    const chapters = await this.chapters.find({
      where: { bookId: id },
      order: { orderIndex: 'ASC' },
    });
    const available = this.books.create({
      id: book.id, kind: book.kind, title: book.title, author: book.author, year: book.year,
      genre: book.genre, category: book.category ?? null, origin: book.origin ?? null, language: book.language ?? null, feedUrl: book.feedUrl ?? null, narrator: book.narrator, description: book.description, coverUrl: book.coverUrl,
      sourceUrl: book.sourceUrl, license: book.license, rating: book.rating, ratingCount: book.ratingCount, plays: book.plays,
      addedAt: book.addedAt, published: book.published,
      chapters: chapters.filter((chapter) => !chapter.publishedAt || chapter.publishedAt <= new Date()),
    });
    return toAngularBook(available, this.r2);
  }

  @Get(':id/chapters')
  async findChapters(@Param('id') id: string) {
    const book = await this.books.findOneBy({ id, published: true });
    if (!book) throw new NotFoundException('Book not found');
    const chapters = await this.chapters.find({ where: { bookId: id }, order: { orderIndex: 'ASC' } });
    const available = chapters.filter((chapter) => !chapter.publishedAt || chapter.publishedAt <= new Date());
    return Promise.all(available.map(async (chapter) => ({
      id: chapter.id,
      book_id: chapter.bookId,
      idx: chapter.orderIndex,
      title: chapter.title,
      duration_sec: chapter.durationSeconds,
      audio_path: chapter.audioPath,
      audio_url: await this.r2.downloadUrlFor(chapter.audioPath),
    })));
  }

  @Get(':id/rating')
  async getRating(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const book = await this.books.findOne({ where: { id, published: true } });
    if (!book) throw new NotFoundException('Book not found');
    const userId = await this.optionalUserId(request);
    return this.ratingSummary(book, userId);
  }

  @Post(':id/rating')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async rateBook(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    const rating = Number(body['rating'] ?? NaN);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be an integer between 1 and 5');
    }
    const book = await this.books.findOne({ where: { id, published: true } });
    if (!book) throw new NotFoundException('Book not found');
    await this.books.query(
      `INSERT INTO public.book_ratings (user_id, book_id, rating, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id, book_id) DO UPDATE SET rating = EXCLUDED.rating, updated_at = now()`,
      [request.user.id, id, rating],
    );
    const fresh = await this.books.findOneBy({ id });
    return this.ratingSummary(fresh ?? book, request.user.id, rating);
  }

  @Delete(':id/rating')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async removeRating(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const book = await this.books.findOne({ where: { id, published: true } });
    if (!book) throw new NotFoundException('Book not found');
    await this.books.query(
      'DELETE FROM public.book_ratings WHERE user_id = $1 AND book_id = $2',
      [request.user.id, id],
    );
    const fresh = await this.books.findOneBy({ id });
    return this.ratingSummary(fresh ?? book, request.user.id, null);
  }

  // Brojač slušanja za „Najslušanije" — javan (i za anonimne slušaoce), bez prijave.
  @Post(':id/play')
  async registerPlay(@Param('id') id: string) {
    try {
      const rows = await this.books.query('SELECT public.increment_book_plays($1) AS plays', [id]);
      return { plays: Number(rows[0]?.plays ?? 0) };
    } catch (err) {
      if ((err as { code?: string }).code === 'P0002') throw new NotFoundException('Book not found');
      throw err;
    }
  }

  private async optionalUserId(request: AuthenticatedRequest): Promise<string | undefined> {
    const token = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return undefined;
    const user = await verifySupabaseAccessToken(
      token,
      this.config.get<string>('auth.supabaseUrl') ?? '',
      this.config.get<string>('auth.supabaseAnonKey') ?? '',
    );
    return user?.id;
  }

  private async ratingSummary(book: Book, userId?: string, knownUserRating?: number | null) {
    let userRating = knownUserRating ?? null;
    if (userId && userRating === null && knownUserRating === undefined) {
      const rows = await this.books.query(
        'SELECT rating FROM public.book_ratings WHERE book_id = $1 AND user_id = $2 LIMIT 1',
        [book.id, userId],
      );
      userRating = rows.length ? Number(rows[0].rating) : null;
    }
    return {
      book_id: book.id,
      rating: Number(book.rating ?? 0),
      ratingCount: Number(book.ratingCount ?? 0),
      userRating: userId ? userRating : null,
    };
  }

  @Post(':id/cover-upload-url')
  @ApiBearerAuth()
  @ApiBody({ type: UploadUrlDto })
  @UseGuards(SupabaseAuthGuard)
  async getCoverUploadUrl(
    @Param('id') id: string,
    @Body() body: UploadUrlDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const book = await this.books.findOneBy({ id });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(id, request.user.id))) throw new ForbiddenException('Only the book owner can upload a cover');
    if (body.folder !== 'covers') throw new BadRequestException('Upload folder must be covers');
    if (!/^[a-zA-Z0-9._-]{1,200}$/.test(body.fileName) || body.fileName.includes('..')) throw new BadRequestException('Invalid filename');
    if (!/^image\/(jpeg|png|webp|avif)$/.test(body.contentType)) throw new BadRequestException('Unsupported cover content type');
    return this.r2.getBookCoverUploadUrl(id, body.contentType, body.fileName);
  }

  @Post(':id/cover')
  @ApiBearerAuth()
  @ApiBody({ type: SetCoverDto })
  @UseGuards(SupabaseAuthGuard)
  async setCover(@Param('id') id: string, @Body() body: SetCoverDto, @Req() request: AuthenticatedRequest) {
    if (!body.key.startsWith(`covers/${id}/`)) {
      throw new BadRequestException('Cover key must be under this book ID');
    }
    const book = await this.books.findOneBy({ id });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(id, request.user.id))) throw new ForbiddenException('Only the book owner can set a cover');
    if (!this.r2.isConfigured()) throw new BadRequestException('R2 is not configured; set R2 credentials first');
    if (!(await this.r2.fileExists(body.key))) throw new NotFoundException('Uploaded cover not found in R2');
    book.coverUrl = body.key;
    return toAngularBook(await this.books.save(book), this.r2);
  }

  @Post()
  @ApiBearerAuth()
  @ApiBody({ type: AdminCreateBookDto })
  @UseGuards(SupabaseAuthGuard)
  async create(@Body() dto: AdminCreateBookDto, @Req() request: AuthenticatedRequest) {
    const id = dto.id;
    if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new BadRequestException('Book id must be a lowercase slug');
    if (dto.coverImageUrl && !/^https?:\/\//i.test(dto.coverImageUrl)) {
      if (!/^covers\/[a-z0-9-]+\/[a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+$/.test(dto.coverImageUrl) || !dto.coverImageUrl.startsWith(`covers/${id}/`)) {
        throw new BadRequestException('coverImageUrl must be a URL or an R2 cover key for this book');
      }
      if (!(await this.r2.fileExists(dto.coverImageUrl))) throw new NotFoundException('Cover file was not found in R2');
    }
    const book = this.books.create({
      id,
      kind: dto.kind ?? 'audiobook',
      title: dto.title,
      author: dto.author,
      year: dto.year ?? null,
      genre: dto.genre as Genre,
      category: dto.category ?? null,
      origin: dto.origin ?? null,
      language: dto.language ?? null,
      feedUrl: dto.feedUrl ?? null,
      narrator: dto.narrator ?? null,
      description: dto.description ?? null,
      coverUrl: dto.coverImageUrl ?? null,
      sourceUrl: dto.sourceUrl ?? null,
      license: dto.license ?? null,
      published: dto.published ?? false,
    });
    const saved = await this.books.save(book);
    await this.books.query(
      'INSERT INTO public.book_owners (book_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [saved.id, request.user.id],
    );
    return toAngularBook(saved, this.r2);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiBody({ type: UpdateBookDto })
  @UseGuards(SupabaseAuthGuard)
  async update(@Param('id') id: string, @Body() dto: UpdateBookDto, @Req() request: AuthenticatedRequest) {
    if (!Object.values(dto).some((value) => value !== undefined)) throw new BadRequestException('Provide at least one book field to update');
    const book = await this.books.findOne({ where: { id } });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(id, request.user.id))) throw new ForbiddenException('Only the book owner can edit this book');
    const validated = validateBookDto(dto.genre, dto.kind, dto.title);
    if (dto.coverImageUrl !== undefined && dto.coverImageUrl !== null) {
      if (/^https?:\/\//i.test(dto.coverImageUrl)) {
        book.coverUrl = dto.coverImageUrl;
      } else if (!/^covers\/[a-z0-9-]+\/[a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+$/.test(dto.coverImageUrl) || !dto.coverImageUrl.startsWith(`covers/${id}/`)) {
        throw new BadRequestException('Cover key must be an uploaded R2 object for this book');
      } else if (!(await this.r2.fileExists(dto.coverImageUrl))) throw new NotFoundException('Cover file was not found in R2');
    }
    Object.assign(book, {
      kind: validated.kind,
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.authorName !== undefined ? { author: dto.authorName } : {}),
      ...(dto.year !== undefined ? { year: dto.year } : {}),
      genre: validated.genre,
      ...(dto.narratorName !== undefined ? { narrator: dto.narratorName } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.category !== undefined ? { category: dto.category ?? null } : {}),
      ...(dto.origin !== undefined ? { origin: dto.origin ?? null } : {}),
      ...(dto.language !== undefined ? { language: dto.language ?? null } : {}),
      ...(dto.feedUrl !== undefined ? { feedUrl: dto.feedUrl ?? null } : {}),
      ...(dto.sourceUrl !== undefined ? { sourceUrl: dto.sourceUrl } : {}),
      ...(dto.license !== undefined ? { license: dto.license } : {}),
      ...(dto.published !== undefined ? { published: dto.published } : {}),
      ...(dto.coverImageUrl === null ? { coverUrl: null } : {}),
    });
    return toAngularBook(await this.books.save(book), this.r2);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const book = await this.books.findOne({ where: { id } });
    if (!book) throw new NotFoundException('Book not found');
    if (!(await this.ownsBook(id, request.user.id))) throw new ForbiddenException('Only the book owner can delete this book');
    const chapters = await this.chapters.findBy({ bookId: id });
    const keys = [
      ...(book.coverUrl?.startsWith('covers/') ? [book.coverUrl] : []),
      ...chapters.map((chapter) => chapter.audioPath).filter((key) => !/^https?:\/\//i.test(key)),
    ];
    await this.books.remove(book);
    await this.r2.deleteFiles(keys).catch(() => undefined);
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

function validateBookDto(genre?: string, kind?: string, title?: string): { genre: string; kind: string } {
  const selectedGenre = genre ?? 'roman';
  const selectedKind = kind ?? 'audiobook';
  if (!['roman', 'pripovetka', 'poezija', 'drama', 'bajka'].includes(selectedGenre)) {
    throw new BadRequestException('Unsupported genre');
  }
  if (!['audiobook', 'podcast'].includes(selectedKind)) throw new BadRequestException('Unsupported book kind');
  if (title !== undefined && !title.trim()) throw new BadRequestException('Title cannot be empty');
  return { genre: selectedGenre, kind: selectedKind };
}

async function toAngularBook(book: Book, r2: R2Service) {
  const chapters = [...(book.chapters ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
  return {
    id: book.id,
    kind: book.kind ?? 'audiobook',
    title: book.title,
    author: book.author,
    year: book.year ?? 0,
      genre: book.genre,
      category: book.category ?? null,
      origin: book.origin ?? null,
      language: book.language ?? null,
      feedUrl: book.feedUrl ?? null,
    narrator: book.narrator ?? '',
    description: book.description ?? '',
      coverUrl: book.coverUrl
      ? await r2.downloadUrlFor(book.coverUrl)
      : undefined,
    sourceUrl: book.sourceUrl ?? undefined,
    license: book.license ?? undefined,
    rating: Number(book.rating ?? 0),
    ratingCount: Number(book.ratingCount ?? 0),
    plays: book.plays ?? 0,
    addedAt: book.addedAt instanceof Date ? book.addedAt.toISOString().slice(0, 10) : String(book.addedAt).slice(0, 10),
    chapters: await Promise.all(chapters.map(async (chapter) => ({
      id: chapter.id,
      title: chapter.title,
      durationSec: chapter.durationSeconds,
      src: await r2.downloadUrlFor(chapter.audioPath),
      orderIndex: chapter.orderIndex,
    }))),
  };
}
