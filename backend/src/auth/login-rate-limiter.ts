import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

@Injectable()
export class LoginRateLimiter {
  constructor(private readonly prisma: PrismaService) {}

  async checkLocked(rateKey: string): Promise<{ locked: boolean; retryAfterSec: number }> {
    const now = new Date();
    const row = await this.prisma.loginRateLimit.findUnique({ where: { rateKey } });
    if (row?.lockedUntil && row.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000)),
      };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  async recordFailure(rateKey: string) {
    const now = new Date();
    const windowExpiresAt = new Date(now.getTime() + WINDOW_MS);
    const lockedUntil = new Date(now.getTime() + LOCK_MS);
    await this.prisma.$executeRaw`
      INSERT INTO login_rate_limits (
        rate_key, fail_count, window_expires_at, locked_until, expires_at, updated_at
      ) VALUES (
        ${rateKey}, 1, ${windowExpiresAt}, NULL, ${windowExpiresAt}, ${now}
      )
      ON DUPLICATE KEY UPDATE
        locked_until = IF(
          window_expires_at <= ${now},
          NULL,
          IF(fail_count + 1 >= ${MAX_FAILS}, ${lockedUntil}, locked_until)
        ),
        fail_count = IF(window_expires_at <= ${now}, 1, fail_count + 1),
        window_expires_at = IF(window_expires_at <= ${now}, ${windowExpiresAt}, window_expires_at),
        expires_at = IF(locked_until IS NOT NULL AND locked_until > ${now}, locked_until, window_expires_at),
        updated_at = ${now}
    `;
  }

  async recordSuccess(rateKey: string) {
    await this.prisma.loginRateLimit.deleteMany({
      where: { rateKey },
    });
  }
}
