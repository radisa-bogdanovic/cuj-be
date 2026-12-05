import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersController } from './users.controller.js';
import { Profile } from './entities/profile.entity.js';
import { Favorite } from './entities/favorite.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { SupabaseAuthGuard } from '../common/supabase-auth.guard.js';
import { Chapter } from '../chapters/entities/chapter.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Profile, Favorite, Book, Chapter])],
  controllers: [UsersController],
  providers: [SupabaseAuthGuard],
})
export class UsersModule {}
