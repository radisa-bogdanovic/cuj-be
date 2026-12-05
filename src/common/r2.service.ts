import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class R2Service {
  private readonly logger = new Logger(R2Service.name);
  private readonly client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;
  private readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    const accountId = this.configService.get<string>('r2.accountId');
    const accessKeyId = this.configService.get<string>('r2.accessKeyId');
    const secretAccessKey = this.configService.get<string>('r2.secretAccessKey');
    this.bucketName = this.configService.get<string>('r2.bucketName') ?? 'zvucne-knjige';
    this.publicUrl = this.configService.get<string>('r2.publicUrl') ?? '';
    this.configured = Boolean(accountId && accessKeyId && secretAccessKey);

    const endpoint = this.configService.get<string>('r2.endpoint') ?? `https://${accountId}.r2.cloudflarestorage.com`;
    this.client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: accessKeyId ?? '',
        secretAccessKey: secretAccessKey ?? '',
      },
    });
  }

  private generateKey(folder: string, originalName: string): string {
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'upload';
    return `${folder}/${randomUUID()}/${safeName}`;
  }

  async uploadFile(
    file: { originalname: string; buffer: Buffer; mimetype: string },
    folder: 'covers' | 'audio',
  ): Promise<{ key: string; url: string }> {
    this.assertConfigured();
    const key = this.generateKey(folder, file.originalname);

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    });

    await this.client.send(command);

    const url = this.publicUrl ? `${this.publicUrl.replace(/\/$/, '')}/${key}` : key;

    this.logger.log(`Uploaded file to R2: ${key}`);
    return { key, url };
  }

  async deleteFile(key: string): Promise<void> {
    this.assertConfigured();
    const command = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    await this.client.send(command);
    this.logger.log(`Deleted file from R2: ${key}`);
  }

  async deleteFiles(keys: string[]): Promise<void> {
    this.assertConfigured();
    if (!keys.length) return;
    for (let offset = 0; offset < keys.length; offset += 1000) {
      await this.client.send(new DeleteObjectsCommand({
        Bucket: this.bucketName,
        Delete: { Objects: keys.slice(offset, offset + 1000).map((Key) => ({ Key })), Quiet: true },
      }));
    }
    this.logger.log(`Deleted ${keys.length} files from R2`);
  }

  async getSignedUploadUrl(
    folder: 'covers' | 'audio',
    contentType: string,
    originalName: string,
  ): Promise<{ key: string; uploadUrl: string; publicUrl: string }> {
    this.assertConfigured();
    const allowedType = folder === 'audio'
      ? /^(audio\/mpeg|audio\/mp4|audio\/aac|audio\/ogg|audio\/wav|audio\/webm)$/.test(contentType)
      : /^(image\/jpeg|image\/png|image\/webp|image\/avif)$/.test(contentType);
    if (!allowedType) throw new ServiceUnavailableException('Invalid upload content type');
    const key = this.generateKey(folder, originalName);

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    const publicUrl = this.publicUrl ? `${this.publicUrl.replace(/\/$/, '')}/${key}` : key;

    return { key, uploadUrl, publicUrl };
  }

  async getSignedBookCoverUploadUrl(
    bookId: string,
    contentType: string,
    originalName: string,
  ): Promise<{ key: string; uploadUrl: string; publicUrl: string }> {
    this.assertConfigured();
    if (!/^image\/(jpeg|png|webp|avif)$/.test(contentType)) {
      throw new ServiceUnavailableException('Invalid cover image content type');
    }
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'cover';
    const key = `covers/${bookId}/${randomUUID()}/${safeName}`;
    const command = new PutObjectCommand({ Bucket: this.bucketName, Key: key, ContentType: contentType });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    return { key, uploadUrl, publicUrl: this.publicUrl ? `${this.publicUrl.replace(/\/$/, '')}/${key}` : key };
  }

  async getSignedBookAudioUploadUrl(
    bookId: string,
    contentType: string,
    originalName: string,
  ): Promise<{ key: string; uploadUrl: string; publicUrl: string }> {
    this.assertConfigured();
    if (!/^audio\/(mpeg|mp4|aac|ogg|wav|webm)$/.test(contentType)) {
      throw new ServiceUnavailableException('Invalid audio content type');
    }
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'audio';
    const key = `audio/${bookId}/${randomUUID()}/${safeName}`;
    const command = new PutObjectCommand({ Bucket: this.bucketName, Key: key, ContentType: contentType });
    const uploadUrl = await getSignedUrl(this.client, command, { expiresIn: 3600 });
    return { key, uploadUrl, publicUrl: this.publicUrl ? `${this.publicUrl.replace(/\/$/, '')}/${key}` : key };
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    this.assertConfigured();
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    return getSignedUrl(this.client, command, { expiresIn });
  }

  async downloadUrlFor(keyOrUrl: string): Promise<string> {
    if (/^https?:\/\//i.test(keyOrUrl)) return keyOrUrl;
    if (this.publicUrl) return this.publicUrlFor(keyOrUrl);
    return this.getSignedDownloadUrl(keyOrUrl);
  }

  async getBookCoverUploadUrl(
    bookId: string,
    contentType: string,
    fileName: string,
  ): Promise<{ key: string; uploadUrl: string; publicUrl: string }> {
    return this.getSignedBookCoverUploadUrl(bookId, contentType, fileName);
  }

  async fileExists(key: string): Promise<boolean> {
    this.assertConfigured();
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      });
      await this.client.send(command);
      return true;
    } catch {
      return false;
    }
  }

  publicUrlFor(key: string): string {
    return this.publicUrl ? `${this.publicUrl.replace(/\/$/, '')}/${key}` : key;
  }

  isConfigured(): boolean {
    return this.configured;
  }

  private assertConfigured(): void {
    if (!this.configured) throw new ServiceUnavailableException('Cloudflare R2 has not been configured');
  }
}
