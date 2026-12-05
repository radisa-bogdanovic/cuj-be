import { ApiProperty } from '@nestjs/swagger';
import { Profile } from '../../users/entities/profile.entity.js';

export class AuthResponseDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty()
  user: Partial<Profile>;

  constructor(accessToken: string, user: Profile) {
    this.accessToken = accessToken;
    this.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
    };
  }
}
