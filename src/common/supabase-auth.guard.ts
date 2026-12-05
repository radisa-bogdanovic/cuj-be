import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type User } from '@supabase/supabase-js';
import type { Request } from 'express';

export type AuthenticatedRequest = Request & { user: User };

export async function verifySupabaseAccessToken(token: string, supabaseUrl: string, anonKey: string): Promise<User | null> {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  private readonly supabaseUrl: string;
  private readonly anonKey: string;

  constructor(config: ConfigService) {
    this.supabaseUrl = config.get<string>('auth.supabaseUrl') ?? '';
    this.anonKey = config.get<string>('auth.supabaseAnonKey') ?? '';
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Valid Supabase access token required');
    if (!this.supabaseUrl || !this.anonKey) {
      throw new UnauthorizedException('Supabase authentication is not configured on the API');
    }

    const user = await verifySupabaseAccessToken(token, this.supabaseUrl, this.anonKey);
    if (!user) throw new UnauthorizedException('Invalid or expired access token');
    request.user = user;
    return true;
  }
}
