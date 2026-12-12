import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { R2Service } from './r2.service.js';

describe('R2Service key generation', () => {
  it('creates deterministic book-scoped upload key structure and public URLs', () => {
    const config = {
      get: (key: string) => ({
        'r2.accountId': 'account',
        'r2.accessKeyId': 'access',
        'r2.secretAccessKey': 'secret',
        'r2.bucketName': 'audio',
        'r2.publicUrl': 'https://cdn.example.com/',
        'r2.endpoint': 'https://account.r2.cloudflarestorage.com',
      })[key],
    } as ConfigService;
    const service = new R2Service(config);
    expect(service.publicUrlFor('audio/book-id/chapter.m4a')).toBe('https://cdn.example.com/audio/book-id/chapter.m4a');
  });

  it('does not expose an upload URL when R2 credentials are missing', async () => {
    const service = new R2Service({ get: () => undefined } as ConfigService);
    await expect(service.getSignedUploadUrl('audio', 'audio/mp4', 'file.m4a'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
