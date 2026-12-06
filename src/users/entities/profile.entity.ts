import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity("profiles")
export class Profile {
  @PrimaryColumn("uuid")
  id: string;

  @Column({ type: "text", nullable: true })
  email: string | null;

  @Column({ name: "full_name", type: "text", nullable: true })
  fullName: string | null;

  @Column({ name: "avatar_url", type: "text", nullable: true })
  avatarUrl: string | null;

  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  settings: Record<string, unknown>;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
