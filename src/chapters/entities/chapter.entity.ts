import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Book } from '../../books/entities/book.entity.js';

@Entity('chapters')
@Unique(['bookId', 'orderIndex'])
export class Chapter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'book_id', type: 'text' })
  bookId: string;

  @Column({ name: 'idx', type: 'int' })
  orderIndex: number;

  @Column()
  title: string;

  @Column({ name: 'duration_sec', type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ name: 'audio_path' })
  audioPath: string;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @ManyToOne(() => Book, (book) => book.chapters, { onDelete: 'CASCADE', createForeignKeyConstraints: false })
  @JoinColumn({ name: 'book_id' })
  book: Book;
}
