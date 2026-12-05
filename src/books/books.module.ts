import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BooksController } from './books.controller.js';
import { Book } from './entities/book.entity.js';
import { Chapter } from '../chapters/entities/chapter.entity.js';
import { SupabaseAuthGuard } from '../common/supabase-auth.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([Book, Chapter])],
  controllers: [BooksController],
  providers: [SupabaseAuthGuard],
})
export class BooksModule {}
