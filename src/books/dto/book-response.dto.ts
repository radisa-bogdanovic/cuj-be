import { ApiProperty } from '@nestjs/swagger';
import { Book } from '../entities/book.entity.js';

export class BookResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string | null;

  @ApiProperty()
  coverImageUrl: string | null;

  @ApiProperty()
  authorName: string;

  @ApiProperty()
  narratorName: string | null;

  @ApiProperty()
  kind: string;

  @ApiProperty()
  year: number | null;

  @ApiProperty()
  genre: string;

  @ApiProperty({ nullable: true })
  category: string | null;

  @ApiProperty({ nullable: true })
  origin: string | null;

  @ApiProperty({ nullable: true })
  language: string | null;

  @ApiProperty({ nullable: true })
  feedUrl: string | null;

  @ApiProperty()
  sourceUrl: string | null;

  @ApiProperty()
  license: string | null;

  @ApiProperty()
  isPublished: boolean;

  @ApiProperty()
  addedAt: Date;

  constructor(book: Book) {
    this.id = book.id;
    this.title = book.title;
    this.description = book.description;
    this.coverImageUrl = book.coverUrl;
    this.authorName = book.author;
    this.narratorName = book.narrator;
    this.kind = book.kind;
    this.year = book.year;
    this.genre = book.genre;
    this.category = book.category ?? null;
    this.origin = book.origin ?? null;
    this.language = book.language ?? null;
    this.feedUrl = book.feedUrl ?? null;
    this.sourceUrl = book.sourceUrl;
    this.license = book.license;
    this.isPublished = book.published;
    this.addedAt = book.addedAt;
  }
}
