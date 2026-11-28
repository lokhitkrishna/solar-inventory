import crypto from 'crypto';
import { createReadStream } from 'fs';
import fs from 'fs/promises';
import path from 'path';
import { Readable } from 'stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

const UPLOAD_TTL_SECONDS = 300;
const DOWNLOAD_TTL_SECONDS = 900;

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new AppError(500, 'STORAGE_MISCONFIGURED', 'S3 storage credentials are not configured');
    }
    s3Client = new S3Client({
      region: env.S3_REGION,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

interface LocalTokenPayload {
  action: 'upload' | 'download';
  storageKey: string;
  mimeType?: string;
  maxBytes?: number;
  exp: number;
}

function signLocalToken(payload: LocalTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyLocalToken(token: string): LocalTokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError(401, 'INVALID_STORAGE_TOKEN', 'Invalid storage token');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(encoded)
    .digest('base64url');

  if (
    sig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
  ) {
    throw new AppError(401, 'INVALID_STORAGE_TOKEN', 'Invalid storage token signature');
  }

  const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalTokenPayload;
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError(401, 'EXPIRED_STORAGE_TOKEN', 'Storage token has expired');
  }
  return payload;
}

export function resolveSafeLocalPath(storageKey: string): string {
  const rootDir = path.resolve(env.LOCAL_UPLOAD_DIR);
  const resolved = path.resolve(rootDir, storageKey);
  if (!resolved.startsWith(rootDir + path.sep)) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key path');
  }
  return resolved;
}

export async function saveLocalObject(storageKey: string, data: Buffer): Promise<void> {
  const targetPath = resolveSafeLocalPath(storageKey);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, data);
}

export async function createPresignedUploadUrl(params: {
  storageKey: string;
  mimeType: string;
  fileSize: number;
  baseUrl: string;
}): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
  if (env.STORAGE_DRIVER === 's3') {
    const client = getS3Client();
    const command = new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: params.storageKey,
      ContentType: params.mimeType,
      ContentLength: params.fileSize,
    });
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: UPLOAD_TTL_SECONDS });
    return { uploadUrl, expiresInSeconds: UPLOAD_TTL_SECONDS };
  }

  const token = signLocalToken({
    action: 'upload',
    storageKey: params.storageKey,
    mimeType: params.mimeType,
    maxBytes: env.MAX_PHOTO_BYTES,
    exp: Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS,
  });
  return {
    uploadUrl: `${params.baseUrl}/storage/upload?token=${encodeURIComponent(token)}`,
    expiresInSeconds: UPLOAD_TTL_SECONDS,
  };
}

export async function createPresignedDownloadUrl(params: {
  storageKey: string;
  baseUrl: string;
}): Promise<string> {
  if (env.STORAGE_DRIVER === 's3') {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: params.storageKey,
    });
    return getSignedUrl(client, command, { expiresIn: DOWNLOAD_TTL_SECONDS });
  }

  const token = signLocalToken({
    action: 'download',
    storageKey: params.storageKey,
    exp: Math.floor(Date.now() / 1000) + DOWNLOAD_TTL_SECONDS,
  });
  return `${params.baseUrl}/storage/download?token=${encodeURIComponent(token)}`;
}

export async function verifyObjectExists(storageKey: string): Promise<{ size: number }> {
  if (env.STORAGE_DRIVER === 's3') {
    try {
      const head = await getS3Client().send(
        new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey }),
      );
      return { size: head.ContentLength ?? 0 };
    } catch {
      throw new AppError(400, 'UPLOAD_NOT_FOUND', 'Uploaded photo object was not found in storage');
    }
  }

  try {
    const stat = await fs.stat(resolveSafeLocalPath(storageKey));
    return { size: stat.size };
  } catch {
    throw new AppError(400, 'UPLOAD_NOT_FOUND', 'Uploaded photo object was not found in storage');
  }
}

export async function deleteStoredObject(storageKey: string): Promise<void> {
  if (env.STORAGE_DRIVER === 's3') {
    await getS3Client().send(
      new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey }),
    );
    return;
  }

  try {
    await fs.unlink(resolveSafeLocalPath(storageKey));
  } catch {
    // Ignore missing local file on cleanup
  }
}

export async function getStoredObjectStream(storageKey: string): Promise<Readable> {
  if (env.STORAGE_DRIVER === 's3') {
    const res = await getS3Client().send(
      new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey }),
    );
    if (!res.Body) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Photo object body is empty');
    }
    return res.Body as Readable;
  }

  const filePath = resolveSafeLocalPath(storageKey);
  await fs.access(filePath);
  return createReadStream(filePath);
}
