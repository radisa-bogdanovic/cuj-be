import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('favorites')
export class Favorite {
  @PrimaryColumn('uuid', { name: 'user_id', primaryKeyConstraintName: 'favorites_pkey' })
  userId: string;

  @PrimaryColumn({ name: 'book_id', type: 'text', primaryKeyConstraintName: 'favorites_pkey' })
  bookId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

}
