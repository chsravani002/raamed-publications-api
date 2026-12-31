import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export const MAX_COVER_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_SAMPLE_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

const UPLOADS_ROOT = path.resolve(process.cwd(), 'public', 'uploads');

export interface StoredAsset {
  url: string;
  storageKey: string;
  sizeBytes: number;
  mimeType: string;
}

export class AssetValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'AssetValidationError';
    this.statusCode = statusCode;
  }
}

function isJpeg(buffer: Buffer): boolean {
  return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

function isPng(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  );
}

function isPdf(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

/**
 * Local disk storage adapter for testing the upload flow.
 * Swap `writeAsset()` with AWS S3 PutObject / GCS bucket.file().save() in production.
 */
async function writeAsset(folder: 'covers' | 'samples', ext: string, buffer: Buffer): Promise<{ url: string; storageKey: string }> {
  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetDir = path.join(UPLOADS_ROOT, folder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, filename), buffer);

  const storageKey = `uploads/${folder}/${filename}`;
  return {
    storageKey,
    url: `/${storageKey}`,
  };
}

export async function saveCoverImage(
  buffer: Buffer,
  mimeType: string,
  originalFilename: string
): Promise<StoredAsset> {
  if (buffer.length === 0) {
    throw new AssetValidationError('Cover image file is empty');
  }
  if (buffer.length > MAX_COVER_IMAGE_BYTES) {
    throw new AssetValidationError('Cover image exceeds maximum allowed size of 5MB', 413);
  }

  const ext = path.extname(originalFilename).toLowerCase();
  const isAllowedJpeg =
    (mimeType === 'image/jpeg' || mimeType === 'image/jpg') &&
    (ext === '.jpg' || ext === '.jpeg' || ext === '') &&
    isJpeg(buffer);
  const isAllowedPng =
    mimeType === 'image/png' && (ext === '.png' || ext === '') && isPng(buffer);

  if (!isAllowedJpeg && !isAllowedPng) {
    throw new AssetValidationError('Cover image must be a valid JPG or PNG file');
  }

  const savedExt = isAllowedPng ? 'png' : 'jpg';
  const normalizedMime = isAllowedPng ? 'image/png' : 'image/jpeg';
  const { url, storageKey } = await writeAsset('covers', savedExt, buffer);

  return { url, storageKey, sizeBytes: buffer.length, mimeType: normalizedMime };
}

export async function saveSamplePdf(
  buffer: Buffer,
  mimeType: string,
  originalFilename: string
): Promise<StoredAsset> {
  if (buffer.length === 0) {
    throw new AssetValidationError('Sample PDF file is empty');
  }
  if (buffer.length > MAX_SAMPLE_PDF_BYTES) {
    throw new AssetValidationError('Sample PDF exceeds maximum allowed size of 15MB', 413);
  }

  const ext = path.extname(originalFilename).toLowerCase();
  if (mimeType !== 'application/pdf' || (ext !== '.pdf' && ext !== '') || !isPdf(buffer)) {
    throw new AssetValidationError('Preview file must be a valid PDF document');
  }

  const { url, storageKey } = await writeAsset('samples', 'pdf', buffer);

  return { url, storageKey, sizeBytes: buffer.length, mimeType: 'application/pdf' };
}
