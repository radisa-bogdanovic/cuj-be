import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChaptersController } from './chapters.controller.js';
import { Chapter } from './entities/chapter.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { SupabaseAuthGuard } from '../common/supabase-auth.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([Chapter, Book])],
  controllers: [ChaptersController],
  providers: [SupabaseAuthGuard],
})
export class ChaptersModule {}
