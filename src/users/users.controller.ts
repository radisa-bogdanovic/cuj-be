import { Controller, Get, Post, Delete, Param, UseGuards, Req, NotFoundException, BadRequestException, Body } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { In, Repository } from 'typeorm';
import { SupabaseAuthGuard, type AuthenticatedRequest } from '../common/supabase-auth.guard.js';
import { Favorite } from './entities/favorite.entity.js';
import { Profile } from './entities/profile.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { R2Service } from '../common/r2.service.js';
import { Chapter } from '../chapters/entities/chapter.entity.js';
import { UpdateProgressDto } from '../listening-progress/dto/update-progress.dto.js';
import { CreateProfileDto } from './dto/create-profile.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('users')
export class UsersController {
  constructor(
    @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
    @InjectRepository(Favorite) private readonly favorites: Repository<Favorite>,
    @InjectRepository(Book) private readonly books: Repository<Book>,
    private readonly r2: R2Service,
  ) {}

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async me(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    const profile = await this.profiles.findOneBy({ id: user.id });
    if (profile) return {
      id: profile.id,
      email: profile.email,
      full_name: profile.fullName,
      avatar_url: profile.avatarUrl,
      settings: profile.settings,
      created_at: profile.createdAt,
    };
    const created = await this.profiles.save(this.profiles.create({
      id: user.id,
      email: user.email ?? null,
      fullName: (user.user_metadata['full_name'] ?? user.user_metadata['name'] ?? null) as string | null,
      avatarUrl: (user.user_metadata['avatar_url'] ?? null) as string | null,
      settings: {},
    }));
    return {
      id: created.id,
      email: created.email,
      full_name: created.fullName,
      avatar_url: created.avatarUrl,
      settings: created.settings,
      created_at: created.createdAt,
    };
  }

  @Get('me/favorite-ids')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getFavoriteIds(@Req() request: AuthenticatedRequest) {
    const rows = await this.favorites.findBy({ userId: request.user.id });
    return rows.map((favorite) => favorite.bookId);
  }

  @Get('me/progress')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getMyProgress(@Req() request: AuthenticatedRequest) {
    const rows = await this.books.query(
      'SELECT book_id, chapter_idx, position_sec, completed, updated_at FROM public.progress WHERE user_id = $1',
      [request.user.id],
    ) as Array<{ book_id: string; chapter_idx: number; position_sec: number; completed: boolean; updated_at: Date }>;
    return rows.map((row) => ({
      book_id: row.book_id,
      chapter_idx: Number(row.chapter_idx),
      position_sec: Number(row.position_sec),
      completed: row.completed,
      updated_at: row.updated_at,
    }));
  }

  @Get('me/listening-history')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getListeningHistory(@Req() request: AuthenticatedRequest) {
    const rows = await this.books.query(
      `SELECT p.book_id, b.title, p.chapter_idx, p.position_sec, p.completed, p.updated_at
       FROM public.progress p
       JOIN public.books b ON b.id = p.book_id
       WHERE p.user_id = $1
       ORDER BY p.updated_at DESC`,
      [request.user.id],
    ) as Array<{ book_id: string; title: string; chapter_idx: number; position_sec: number; completed: boolean; updated_at: Date }>;
    return rows.map((row) => ({
      book_id: row.book_id,
      title: row.title,
      chapter_idx: Number(row.chapter_idx),
      position_sec: Number(row.position_sec),
      completed: row.completed,
      updated_at: row.updated_at,
    }));
  }

  @Get('me/settings')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getSettings(@Req() request: AuthenticatedRequest) {
    const profile = await this.profiles.findOneBy({ id: request.user.id });
    return profile?.settings ?? {};
  }

  @Post('me/settings')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ type: UpdateSettingsDto })
  async updateSettings(@Req() request: AuthenticatedRequest, @Body() settings: UpdateSettingsDto) {
    const profile = await this.profiles.findOneBy({ id: request.user.id }) ?? this.profiles.create({
      id: request.user.id,
      email: request.user.email ?? null,
      fullName: (request.user.user_metadata['full_name'] ?? request.user.user_metadata['name'] ?? null) as string | null,
      avatarUrl: (request.user.user_metadata['avatar_url'] ?? null) as string | null,
      settings: {},
    });
    const current = profile.settings ?? {};
    profile.settings = Object.assign({}, current, settings);
    return (await this.profiles.save(profile)).settings;
  }

  @Post('me/progress/:bookId')
  @ApiBody({ type: UpdateProgressDto })
  async upsertProgress(
    @Req() request: AuthenticatedRequest,
    @Param('bookId') bookId: string,
    @Body() body: UpdateProgressDto,
  ) {
    if (!Number.isInteger(body.chapterIndex ?? 0) || (body.chapterIndex ?? 0) < 0) throw new BadRequestException('Invalid chapter index');
    if (!Number.isFinite(body.currentTime) || body.currentTime < 0) throw new BadRequestException('currentTime must be a non-negative number');
    if (!(await this.books.existsBy({ id: bookId, published: true }))) throw new NotFoundException('Book not found');
    await this.books.query(
      `INSERT INTO public.progress (user_id, book_id, chapter_idx, position_sec, completed, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id, book_id) DO UPDATE SET
         chapter_idx = excluded.chapter_idx,
         position_sec = excluded.position_sec,
         completed = public.progress.completed OR excluded.completed,
         updated_at = now()`,
      [request.user.id, bookId, body.chapterIndex ?? 0, body.currentTime, body.completed ?? false],
    );
    return { user_id: request.user.id, book_id: bookId, chapter_idx: body.chapterIndex ?? 0, position_sec: body.currentTime };
  }

  @Get('me/favorites')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getFavorites(@Req() request: AuthenticatedRequest) {
    const rows = await this.favorites.findBy({ userId: request.user.id });
    return rows.map((favorite) => ({ user_id: favorite.userId, book_id: favorite.bookId, created_at: favorite.createdAt }));
  }

  @Get('me/favorite-books')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getFavoriteBooks(@Req() request: AuthenticatedRequest) {
    const rows = await this.favorites.findBy({ userId: request.user.id });
    if (rows.length === 0) return [];
    const books = await this.books.find({ where: { id: In(rows.map((row) => row.bookId)), published: true } });
    const chapters = books.length
      ? await this.books.manager.getRepository(Chapter).find({ where: { bookId: In(books.map((book) => book.id)) }, order: { orderIndex: 'ASC' } })
      : [];
    return Promise.all(books.map(async (book) => ({
      id: book.id,
      title: book.title,
      author: book.author,
      year: book.year ?? 0,
      genre: book.genre as import('../books/entities/book.entity.js').Book['genre'],
      narrator: book.narrator ?? '',
      description: book.description ?? '',
      coverUrl: book.coverUrl ? await this.r2.downloadUrlFor(book.coverUrl) : undefined,
      sourceUrl: book.sourceUrl ?? undefined,
      license: book.license ?? undefined,
      rating: Number(book.rating ?? 0),
      plays: book.plays ?? 0,
      addedAt: book.addedAt.toISOString().slice(0, 10),
      chapters: await Promise.all(chapters.filter((chapter) => chapter.bookId === book.id && book.published && (!chapter.publishedAt || chapter.publishedAt <= new Date())).sort((a, b) => a.orderIndex - b.orderIndex).map(async (chapter) => ({
        id: chapter.id, title: chapter.title, durationSec: chapter.durationSeconds,
        src: await this.r2.downloadUrlFor(chapter.audioPath),
      }))),
    })));
  }

  @Get('me/profile')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getProfile(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    const profile = await this.profiles.findOneBy({ id: user.id });
    if (profile) return {
      id: profile.id,
      email: profile.email,
      full_name: profile.fullName,
      avatar_url: profile.avatarUrl,
      settings: profile.settings,
      created_at: profile.createdAt,
    };
    const created = this.profiles.create({
      id: user.id,
      email: user.email ?? null,
      fullName: (user.user_metadata['full_name'] ?? user.user_metadata['name'] ?? null) as string | null,
      avatarUrl: (user.user_metadata['avatar_url'] ?? null) as string | null,
      settings: {},
    });
    const saved = await this.profiles.save(created);
    return {
      id: saved.id,
      email: saved.email,
      full_name: saved.fullName,
      avatar_url: saved.avatarUrl,
      settings: saved.settings,
      created_at: saved.createdAt,
    };
  }

  @Post('me/profile')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ type: CreateProfileDto })
  async updateProfile(@Req() request: AuthenticatedRequest, @Body() body: CreateProfileDto) {
    const profile = await this.profiles.findOneBy({ id: request.user.id }) ?? this.profiles.create({
      id: request.user.id,
      email: request.user.email ?? null,
      fullName: (request.user.user_metadata['full_name'] ?? request.user.user_metadata['name'] ?? null) as string | null,
      avatarUrl: (request.user.user_metadata['avatar_url'] ?? null) as string | null,
      settings: {},
    });
    if (body.fullName !== undefined) profile.fullName = body.fullName.slice(0, 200);
    if (body.avatar !== undefined) profile.avatarUrl = body.avatar.slice(0, 2048);
    const saved = await this.profiles.save(profile);
    return {
      id: saved.id,
      email: saved.email,
      full_name: saved.fullName,
      avatar_url: saved.avatarUrl,
      settings: saved.settings,
      created_at: saved.createdAt,
    };
  }

  @Post('me/favorites/:bookId')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async addFavorite(@Req() request: AuthenticatedRequest, @Param('bookId') bookId: string) {
    if (!(await this.books.existsBy({ id: bookId, published: true }))) throw new NotFoundException('Book not found');
    await this.favorites.upsert({ userId: request.user.id, bookId }, ['userId', 'bookId']);
    return { user_id: request.user.id, book_id: bookId };
  }

  @Delete('me/favorites/:bookId')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async removeFavorite(@Req() request: AuthenticatedRequest, @Param('bookId') bookId: string) {
    await this.favorites.delete({ userId: request.user.id, bookId });
    return { deleted: true };
  }
}
