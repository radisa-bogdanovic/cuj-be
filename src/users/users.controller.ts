import { Controller, Get, Post, Delete, Param, UseGuards, Req, NotFoundException, BadRequestException, Body, ServiceUnavailableException } from '@nestjs/common';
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
import { DataSource } from 'typeorm';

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
    private readonly dataSource: DataSource,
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
    try {
      return await this.dataSource.query(
        `SELECT id, book_id, chapter_idx, started_at, ended_at, listened_seconds, completed
         FROM public.listening_sessions
         WHERE user_id = $1
         ORDER BY started_at DESC
         LIMIT 100`,
        [request.user.id],
      ) as Array<{ id: string; book_id: string; chapter_idx: number; started_at: Date; ended_at: Date | null; listened_seconds: number; completed: boolean }>;
    } catch {
      throw new ServiceUnavailableException('Listening history is not configured. Run supabase/listening-sessions.sql first.');
    }
  }

  @Post('me/listening-sessions/start')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ schema: { type: 'object', required: ['bookId', 'chapterIndex'], properties: { bookId: { type: 'string' }, chapterIndex: { type: 'integer', minimum: 0 } } } })
  async startListeningSession(@Req() request: AuthenticatedRequest, @Body() body: { bookId: string; chapterIndex: number }) {
    if (!body.bookId || !Number.isInteger(body.chapterIndex) || body.chapterIndex < 0) {
      throw new BadRequestException('Valid bookId and chapterIndex are required');
    }
    if (!(await this.books.existsBy({ id: body.bookId, published: true }))) throw new NotFoundException('Book not found');
    try {
      const [session] = await this.dataSource.query(
        `INSERT INTO public.listening_sessions (user_id, book_id, chapter_idx)
         VALUES ($1, $2, $3)
         RETURNING id, book_id, chapter_idx, started_at`,
        [request.user.id, body.bookId, body.chapterIndex],
      ) as Array<{ id: string; book_id: string; chapter_idx: number; started_at: Date }>;
      return session;
    } catch {
      throw new ServiceUnavailableException('Listening history is not configured. Run supabase/listening-sessions.sql first.');
    }
  }

  @Post('me/listening-sessions/:sessionId/finish')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ schema: { type: 'object', required: ['listenedSeconds'], properties: { listenedSeconds: { type: 'integer', minimum: 0 }, completed: { type: 'boolean' } } } })
  async finishListeningSession(
    @Req() request: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
    @Body() body: { listenedSeconds: number; completed?: boolean },
  ) {
    if (!Number.isInteger(body.listenedSeconds) || body.listenedSeconds < 0) {
      throw new BadRequestException('listenedSeconds must be a non-negative integer');
    }
    try {
      const result = await this.dataSource.query(
        `UPDATE public.listening_sessions
         SET ended_at = now(), listened_seconds = $1, completed = $2
         WHERE id = $3 AND user_id = $4
         RETURNING id, ended_at, listened_seconds, completed`,
        [body.listenedSeconds, body.completed ?? false, sessionId, request.user.id],
      ) as Array<{ id: string; ended_at: Date; listened_seconds: number; completed: boolean }>;
      if (!result.length) throw new NotFoundException('Listening session not found');
      return result[0];
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException('Listening history is not configured. Run supabase/listening-sessions.sql first.');
    }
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

  /**
   * Nagoveštaj lokacije za predlog jezika sadržaja: država dolazi iz
   * Cloudflare zaglavlja kad API radi iza njega; lokalno je obično null
   * (frontend tada koristi vremensku zonu i jezik uređaja). IP se ne čuva.
   */
  @Get('me/locale-hint')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  getLocaleHint(@Req() request: AuthenticatedRequest) {
    const raw = request.headers['cf-ipcountry'];
    const country = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase() ?? '';
    return { country: /^[A-Z]{2}$/.test(country) ? country : null, timezone: null };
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

  /** Obriši sačuvani napredak za jedan naslov sa naloga (korpa u „Nastavi sa
   *  slušanjem“). Briše se samo red iz progress tabele — broj puštanja
   *  naslova (plays) se ne dira. */
  @Delete('me/progress/:bookId')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async deleteProgress(@Req() request: AuthenticatedRequest, @Param('bookId') bookId: string) {
    await this.books.query(
      'DELETE FROM public.progress WHERE user_id = $1 AND book_id = $2',
      [request.user.id, bookId],
    );
    return { deleted: true };
  }

  /**
   * Progres slušanja lokalne biblioteke (ll): fajlovi nikad ne idu na server,
   * u bazu se čuva samo pozicija (sekunde) i osnovne informacije o fajlu/naslovu.
   * Red je vezan za otisak fajla (chapter_key = ime|veličina), NE za books —
   * lokalni naslovi ne postoje u tabeli books (zato FK ka books ovde nema,
   * za razliku od tabele progress). Tabela: supabase/local-progress.sql.
   */
  @Get('me/local-progress')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async getMyLocalProgress(@Req() request: AuthenticatedRequest) {
    try {
      const rows = await this.books.query(
        `SELECT chapter_key, chapter_idx, position_sec, duration_sec, title, chapter_title, completed, updated_at
         FROM public.local_progress WHERE user_id = $1 ORDER BY updated_at DESC`,
        [request.user.id],
      ) as Array<{ chapter_key: string; chapter_idx: number; position_sec: number; duration_sec: number | null; title: string | null; chapter_title: string | null; completed: boolean; updated_at: Date }>;
      return rows.map((row) => ({
        chapter_key: row.chapter_key,
        chapter_idx: Number(row.chapter_idx),
        position_sec: Number(row.position_sec),
        duration_sec: row.duration_sec === null ? null : Number(row.duration_sec),
        title: row.title,
        chapter_title: row.chapter_title,
        completed: row.completed,
        updated_at: row.updated_at,
      }));
    } catch {
      throw new ServiceUnavailableException('Local progress is not configured. Run supabase/local-progress.sql first.');
    }
  }

  @Post('me/local-progress')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  @ApiBody({ schema: { type: 'object', required: ['chapterKey', 'currentTime'], properties: { chapterKey: { type: 'string' }, chapterIndex: { type: 'integer', minimum: 0 }, currentTime: { type: 'number', minimum: 0 }, durationSec: { type: 'number', minimum: 0 }, title: { type: 'string' }, chapterTitle: { type: 'string' }, completed: { type: 'boolean' } } } })
  async upsertLocalProgress(
    @Req() request: AuthenticatedRequest,
    @Body() body: { chapterKey: string; chapterIndex?: number; currentTime: number; durationSec?: number | null; title?: string | null; chapterTitle?: string | null; completed?: boolean },
  ) {
    const chapterKey = typeof body?.chapterKey === 'string' ? body.chapterKey.trim() : '';
    const chapterIndex = body?.chapterIndex ?? 0;
    if (!chapterKey || chapterKey.length > 512) throw new BadRequestException('Invalid chapterKey');
    if (!Number.isInteger(chapterIndex) || chapterIndex < 0) throw new BadRequestException('Invalid chapter index');
    if (!Number.isFinite(body?.currentTime) || body.currentTime < 0) throw new BadRequestException('currentTime must be a non-negative number');
    if (body.durationSec !== undefined && body.durationSec !== null && (!Number.isFinite(body.durationSec) || body.durationSec < 0)) {
      throw new BadRequestException('Invalid durationSec');
    }
    const title = typeof body.title === 'string' ? body.title.slice(0, 500) : null;
    const chapterTitle = typeof body.chapterTitle === 'string' ? body.chapterTitle.slice(0, 500) : null;
    try {
      await this.books.query(
        `INSERT INTO public.local_progress (user_id, chapter_key, chapter_idx, position_sec, duration_sec, title, chapter_title, completed, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
         ON CONFLICT (user_id, chapter_key) DO UPDATE SET
           chapter_idx = excluded.chapter_idx,
           position_sec = excluded.position_sec,
           duration_sec = coalesce(excluded.duration_sec, public.local_progress.duration_sec),
           title = coalesce(excluded.title, public.local_progress.title),
           chapter_title = coalesce(excluded.chapter_title, public.local_progress.chapter_title),
           completed = public.local_progress.completed OR excluded.completed,
           updated_at = now()`,
        [request.user.id, chapterKey, chapterIndex, body.currentTime, body.durationSec ?? null, title, chapterTitle, body.completed ?? false],
      );
    } catch {
      throw new ServiceUnavailableException('Local progress is not configured. Run supabase/local-progress.sql first.');
    }
    return { chapter_key: chapterKey, chapter_idx: chapterIndex, position_sec: body.currentTime };
  }

  /** Obriši progres jednog lokalnog fajla (otisak iz URL-a stiže kodiran). */
  @Delete('me/local-progress/:chapterKey')
  @ApiBearerAuth()
  @UseGuards(SupabaseAuthGuard)
  async deleteLocalProgress(@Req() request: AuthenticatedRequest, @Param('chapterKey') chapterKey: string) {
    const key = (chapterKey ?? '').trim();
    if (!key || key.length > 512) throw new BadRequestException('Invalid chapterKey');
    try {
      await this.books.query(
        'DELETE FROM public.local_progress WHERE user_id = $1 AND chapter_key = $2',
        [request.user.id, key],
      );
    } catch {
      throw new ServiceUnavailableException('Local progress is not configured. Run supabase/local-progress.sql first.');
    }
    return { deleted: true };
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
      kind: book.kind ?? 'audiobook',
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
