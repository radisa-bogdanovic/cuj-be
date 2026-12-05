import { ApiProperty } from '@nestjs/swagger';
import { Profile } from '../entities/profile.entity.js';

export class UserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  fullName: string | null;

  @ApiProperty()
  avatarUrl: string | null;

  constructor(user: Profile) {
    this.id = user.id;
    this.email = user.email ?? '';
    this.fullName = user.fullName;
    this.avatarUrl = user.avatarUrl;
  }
}
