import { UnauthorizedException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';

describe('SupabaseAuthGuard', () => {
    const config = {
    get: (key: string) => ({
      'auth.supabaseUrl': 'https://example.supabase.co',
      'auth.supabaseAnonKey': 'anon-key',
    })[key],
  } as ConfigService;

  it('rejects a missing bearer token before making a network request', async () => {
    const guard = new SupabaseAuthGuard(config);
    const request = { headers: {} };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token if the Supabase project configuration is absent', async () => {
    const guard = new SupabaseAuthGuard({ get: () => undefined } as ConfigService);
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer sample-token' } }) }),
    } as unknown as ExecutionContext;
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

});
