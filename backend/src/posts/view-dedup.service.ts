import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

const TTL_MS = 30 * 60 * 1000;

@Injectable()
export class ViewDedupService {
  constructor(private readonly prisma: PrismaService) {}

  hashIpUa(clientIp: string, userAgent: string): string {
    return createHash('sha256').update(`${clientIp}|${userAgent}`).digest('hex').slice(0, 24);
  }

  newVid(): string {
    return randomBytes(16).toString('hex');
  }

  async tryRemember(key: string): Promise<boolean> {
    await this.prisma.postViewDedup.deleteMany({
      where: { dedupKey: key, expiresAt: { lte: new Date() } },
    });
    try {
      await this.prisma.postViewDedup.create({
        data: {
          dedupKey: key,
          expiresAt: new Date(Date.now() + TTL_MS),
        },
      });
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return false;
      }
      throw e;
    }
  }
}
