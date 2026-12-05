import { registerAs } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import { Book } from '../books/entities/book.entity.js';
import { Chapter } from '../chapters/entities/chapter.entity.js';
import { ListeningProgress } from '../listening-progress/entities/listening-progress.entity.js';
import { Favorite } from '../users/entities/favorite.entity.js';
import { Profile } from '../users/entities/profile.entity.js';

export default registerAs('database', (): DataSourceOptions => {
  const url = process.env.DATABASE_URL;
  const ssl = process.env.DATABASE_SSL === 'true';
  return {
    type: 'postgres',
    ...(url
      ? { url }
      : {
          host: process.env.DATABASE_HOST,
          port: Number.parseInt(process.env.DATABASE_PORT ?? '5432', 10),
          username: process.env.DATABASE_USERNAME,
          password: process.env.DATABASE_PASSWORD,
          database: process.env.DATABASE_NAME ?? 'postgres',
        }),
    ssl: ssl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' } : false,
    entities: [Profile, Book, Chapter, Favorite, ListeningProgress],
    // The schema is managed by zvucne-knjige/supabase/schema.sql, never auto-mutate it.
    synchronize: false,
    logging: process.env.NODE_ENV === 'development',
    extra: { max: Number.parseInt(process.env.DATABASE_POOL_SIZE ?? '10', 10) },
  };
});
