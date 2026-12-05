import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { BooksModule } from './books/books.module.js';
import { ChaptersModule } from './chapters/chapters.module.js';
import { ListeningProgressModule } from './listening-progress/listening-progress.module.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import appConfig from './config/app.config.js';
import authConfig from './config/auth.config.js';
import databaseConfig from './config/database.config.js';
import r2Config from './config/r2.config.js';
import { StorageModule } from './common/storage.module.js';
import { Profile } from './users/entities/profile.entity.js';
import { Book } from './books/entities/book.entity.js';
import { Chapter } from './chapters/entities/chapter.entity.js';
import { Favorite } from './users/entities/favorite.entity.js';
import { ListeningProgress } from './listening-progress/entities/listening-progress.entity.js';
import type { DataSourceOptions } from 'typeorm';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'], load: [appConfig, authConfig, databaseConfig, r2Config] }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const database = config.get<DataSourceOptions>('database')!;
        const baseOptions = database as unknown as Record<string, unknown>;
        return { ...baseOptions, entities: [Profile, Book, Chapter, Favorite, ListeningProgress] } as unknown as DataSourceOptions;
      },
    }),
    StorageModule,
    AuthModule,
    UsersModule,
    BooksModule,
    ChaptersModule,
    ListeningProgressModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
