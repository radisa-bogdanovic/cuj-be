import { Column, CreateDateColumn, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { Chapter } from '../../chapters/entities/chapter.entity.js';

export type Genre = 'roman' | 'pripovetka' | 'poezija' | 'drama' | 'bajka' | 'podkast';

@Entity('books')
export class Book {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text', default: 'audiobook' })
  kind: string;

  @Column()
  title: string;

  @Column()
  author: string;

  @Column({ type: 'int', nullable: true })
  year: number | null;

  @Column({ type: 'text', default: 'roman' })
  genre: Genre;

  @Column({ nullable: true })
  narrator: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'cover_url', nullable: true })
  coverUrl: string | null;

  @Column({ name: 'source_url', nullable: true })
  sourceUrl: string | null;

  @Column({ nullable: true })
  license: string | null;

  @Column({ type: 'numeric', precision: 2, scale: 1, default: 0 })
  rating: string;

  @Column({ type: 'int', default: 0 })
  plays: number;

  @CreateDateColumn({ name: 'added_at', type: 'timestamptz' })
  addedAt: Date;

  @Column({ type: 'boolean', default: true })
  published: boolean;

  @OneToMany(() => Chapter, (chapter) => chapter.book)
  chapters: Chapter[];

}
