import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SupabaseAuthGuard, type AuthenticatedRequest } from '../common/supabase-auth.guard.js';
import { ApiOkResponse } from '@nestjs/swagger';

@ApiTags('auth')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('auth')
export class AuthController {
  @Get('me')
  @ApiOkResponse({ description: 'Authenticated Supabase user profile' })
  me(@Req() request: AuthenticatedRequest) {
    const { id, email, user_metadata: metadata } = request.user;
    return {
      id,
      email: email ?? null,
      full_name: metadata['full_name'] ?? metadata['name'] ?? null,
      avatar_url: metadata['avatar_url'] ?? null,
    };
  }
}
