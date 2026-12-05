import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ListeningProgressController } from './listening-progress.controller.js';
import { ListeningProgress } from './entities/listening-progress.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { SupabaseAuthGuard } from '../common/supabase-auth.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([ListeningProgress, Book])],
  controllers: [ListeningProgressController],
  providers: [SupabaseAuthGuard],
})
export class ListeningProgressModule {}
