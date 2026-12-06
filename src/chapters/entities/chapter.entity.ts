import * as typeorm from "typeorm";

import { Book } from "../../books/entities/book.entity.js";

@typeorm.Entity("chapters")
@typeorm.Unique(["bookId", "orderIndex"])
export class Chapter {
  @typeorm.PrimaryGeneratedColumn("uuid")
  id: string;

  @typeorm.Column({ name: "book_id", type: "text" })
  bookId: string;

  @typeorm.Column({ name: "idx", type: "int" })
  orderIndex: number;

  @typeorm.Column()
  title: string;

  @typeorm.Column({ name: "duration_sec", type: "int", default: 0 })
  durationSeconds: number;

  @typeorm.Column({ name: "audio_path" })
  audioPath: string;

  @typeorm.Column({ name: "published_at", type: "timestamptz", nullable: true })
  publishedAt: Date | null;

  @typeorm.ManyToOne(() => Book, (book) => book.chapters, {
    onDelete: "CASCADE",
    createForeignKeyConstraints: false,
  })
  @typeorm.JoinColumn({ name: "book_id" })
  book: typeorm.Relation<Book>;
}
