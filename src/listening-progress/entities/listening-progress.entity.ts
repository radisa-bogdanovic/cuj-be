import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('progress')
export class ListeningProgress {
  @PrimaryColumn('uuid', { name: 'user_id', primaryKeyConstraintName: 'progress_pkey' })
  userId: string;

  @PrimaryColumn({ name: 'book_id', type: 'text', primaryKeyConstraintName: 'progress_pkey' })
  bookId: string;

  @Column({ name: 'chapter_idx', type: 'int', default: 0 })
  chapterIndex: number;

  @Column({ name: 'position_sec', type: 'numeric', default: 0 })
  positionSeconds: string;

  @Column({ name: 'completed', type: 'boolean', default: false })
  completed: boolean;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt: Date;

}
