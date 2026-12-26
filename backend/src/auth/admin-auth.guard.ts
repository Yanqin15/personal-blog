import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors';
import { AuthService } from './auth.service';

export type JwtPayload = {
  sub: number;
  username: string;
  jti: string;
  ver: number;
  exp?: number;
};

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    const token = req.cookies?.admin_token as string | undefined;
    if (!token) throw Errors.unauthorized();
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw Errors.unauthorized();
    }
    if (!payload?.jti || (await this.auth.isRevoked(payload.jti))) {
      throw Errors.unauthorized();
    }
    const user = await this.prisma.user.findUnique({ where: { id: Number(payload.sub) } });
    if (!user || payload.ver !== user.tokenVersion) {
      throw Errors.unauthorized();
    }
    req.user = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      jti: payload.jti,
      exp: payload.exp,
    };
    return true;
  }
}
