import * as typeorm from "typeorm";
import { Chapter } from "../../chapters/entities/chapter.entity.js";

export type Genre =
  "roman" | "pripovetka" | "poezija" | "drama" | "bajka";

@typeorm.Entity("books")
export class Book {
  @typeorm.PrimaryColumn({ type: "text" })
  id: string;

  @typeorm.Column({ type: "text", default: "audiobook" })
  kind: string;

  @typeorm.Column({ type: "text" })
  title: string;

  @typeorm.Column({ type: "text" })
  author: string;

  @typeorm.Column({ type: "int", nullable: true })
  year: number | null;

  @typeorm.Column({ type: "text", default: "roman" })
  genre: Genre;

  // Kategorija podcasta (vesti-drustvo, sport…); za audio-knjige je NULL — one koriste genre.
  @typeorm.Column({ type: "text", nullable: true })
  category: string | null;

  // Poreklo podkasta: domaci (sr/hr/bs/cg) ili strani; za audio-knjige je NULL.
  @typeorm.Column({ type: "text", nullable: true })
  origin: string | null;

  // Jezik sadržaja (ISO kod: sr, en, de, fr, es, ru…); kod audio-knjiga je NULL.
  @typeorm.Column({ type: "text", nullable: true })
  language: string | null;

  // RSS adresa podkasta za online sync; za audio-knjige je NULL.
  @typeorm.Column({ name: "feed_url", type: "text", nullable: true })
  feedUrl: string | null;

  @typeorm.Column({ type: "text", nullable: true })
  narrator: string | null;

  @typeorm.Column({ type: "text", nullable: true })
  description: string | null;

  @typeorm.Column({ name: "cover_url", type: "text", nullable: true })
  coverUrl: string | null;

  @typeorm.Column({ name: "source_url", type: "text", nullable: true })
  sourceUrl: string | null;

  @typeorm.Column({ type: "text", nullable: true })
  license: string | null;

  @typeorm.Column({ type: "numeric", precision: 2, scale: 1, default: 0 })
  rating: string;

  @typeorm.Column({ name: "rating_count", type: "int", default: 0 })
  ratingCount: number;

  @typeorm.Column({ type: "int", default: 0 })
  plays: number;

  @typeorm.CreateDateColumn({ name: "added_at", type: "timestamptz" })
  addedAt: Date;

  @typeorm.Column({ type: "boolean", default: true })
  published: boolean;

  @typeorm.OneToMany(() => Chapter, (chapter) => chapter.book)
  chapters: typeorm.Relation<Chapter[]>;
}
