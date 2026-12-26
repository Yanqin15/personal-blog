import { Injectable, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import FileType from 'file-type';
import { mkdir, writeFile } from 'fs/promises';
import { basename, extname, join, resolve } from 'path';
import { Errors } from '../common/errors';

const FORMAT_ERROR = '不支持的文件格式或文件内容异常，仅支持 JPG、PNG、WebP、GIF';

const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const EXT_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

@Injectable()
export class UploadsService implements OnModuleInit {
  async onModuleInit() {
    await mkdir(this.uploadRoot(), { recursive: true });
  }

  uploadRoot() {
    return resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
  }

  maxBytes() {
    return Number(process.env.UPLOAD_MAX_BYTES || 5242880);
  }

  async saveImage(file?: Express.Multer.File) {
    if (!file || !file.buffer?.length) {
      throw Errors.validation(FORMAT_ERROR);
    }
    if (file.size > this.maxBytes() || file.buffer.length > this.maxBytes()) {
      throw Errors.validation('文件大小超过 5 MB 上限');
    }

    const detected = await FileType.fromBuffer(file.buffer);
    if (!detected || !MIME_EXT[detected.mime]) {
      throw Errors.validation(FORMAT_ERROR);
    }

    const original = basename(String(file.originalname || '').replace(/\\/g, '/'));
    const originalExt = extname(original).toLowerCase();
    if (originalExt) {
      const expectedMime = EXT_MIME[originalExt];
      if (!expectedMime || expectedMime !== detected.mime) {
        throw Errors.validation(FORMAT_ERROR);
      }
    }

    const now = new Date();
    const yyyy = String(now.getFullYear());
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const ext = originalExt === '.jpeg' ? '.jpg' : MIME_EXT[detected.mime];
    const filename = `${randomUUID()}${ext}`;
    const dir = join(this.uploadRoot(), yyyy, mm);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, filename), file.buffer);

    return {
      url: `/uploads/${yyyy}/${mm}/${filename}`,
      size: file.buffer.length,
      mimeType: detected.mime,
    };
  }
}
