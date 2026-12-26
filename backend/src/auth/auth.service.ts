import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { Response } from 'express';
import ms, { StringValue } from 'ms';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors';
import { USERNAME_REGEX } from '../common/utils/slug.util';
import { LoginRateLimiter } from './login-rate-limiter';

const DUMMY_BCRYPT_HASH = '$2a$12$vcWcxaua1QADk6wlR3YDGeaob76SqPio.TUhHDYLhnhw4Nsj/7x/K';

function jwtExpiresMs(): number {
  const raw = (process.env.JWT_EXPIRES_IN || '7d') as StringValue;
  const parsed = ms(raw);
  return typeof parsed === 'number' && parsed > 0 ? parsed : (ms('7d') as number);
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly limiter: LoginRateLimiter,
  ) {}

  async onModuleInit() {
    const count = await this.prisma.user.count();
    if (count > 0) {
      this.logger.log('Admin already exists, skip bootstrap');
      return;
    }
    const username = process.env.ADMIN_USERNAME || 'admin';
    const password = process.env.ADMIN_PASSWORD || '';
    const displayName = process.env.ADMIN_DISPLAY_NAME || '博主';
    if (!USERNAME_REGEX.test(username) || password.length < 8) {
      throw new Error('ADMIN_USERNAME/ADMIN_PASSWORD invalid for bootstrap');
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await this.prisma.user.create({
      data: { username, passwordHash, displayName, tokenVersion: 1 },
    });
    this.logger.log(`Bootstrapped admin user ${username}`);
  }

  async isRevoked(jti: string): Promise<boolean> {
    const row = await this.prisma.revokedToken.findUnique({ where: { jti } });
    if (!row) return false;
    if (row.expiresAt <= new Date()) {
      return false;
    }
    return true;
  }

  async revoke(jti: string, expSec?: number) {
    const expiresAt = expSec ? new Date(expSec * 1000) : new Date(Date.now() + jwtExpiresMs());
    await this.prisma.revokedToken.upsert({
      where: { jti },
      create: { jti, expiresAt },
      update: { expiresAt },
    });
  }

  cookieOptions() {
    const secure = String(process.env.COOKIE_SECURE).toLowerCase() === 'true';
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: jwtExpiresMs(),
      secure,
    };
  }

  async login(username: string, password: string, clientIp: string, res: Response) {
    const rateKey = `ip:${clientIp}`;
    const lock = await this.limiter.checkLocked(rateKey);
    if (lock.locked) {
      throw Errors.tooMany(lock.retryAfterSec);
    }

    const user = await this.prisma.user.findUnique({ where: { username } });
    const hash = user?.passwordHash || DUMMY_BCRYPT_HASH;
    const ok = await bcrypt.compare(password, hash);
    if (!user || !ok) {
      await this.limiter.recordFailure(rateKey);
      throw Errors.unauthorized('用户名或密码错误');
    }

    await this.limiter.recordSuccess(rateKey);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const jti = randomUUID();
    const token = await this.jwt.signAsync({
      sub: user.id,
      username: user.username,
      jti,
      ver: user.tokenVersion,
    });
    res.cookie('admin_token', token, this.cookieOptions());
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
    };
  }

  async logout(jti: string | undefined, exp: number | undefined, res: Response) {
    if (jti) await this.revoke(jti, exp);
    const opts = this.cookieOptions();
    res.clearCookie('admin_token', {
      httpOnly: opts.httpOnly,
      sameSite: opts.sameSite,
      path: opts.path,
      secure: opts.secure,
    });
    return { ok: true };
  }
}
