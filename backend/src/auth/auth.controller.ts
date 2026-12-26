import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto';
import { AdminAuthGuard } from './admin-auth.guard';
import { getClientIp } from '../common/utils/client-ip.util';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(dto.username, dto.password, getClientIp(req), res);
  }

  @Post('logout')
  @UseGuards(AdminAuthGuard)
  logout(
    @Req() req: Request & { user: { jti: string; exp?: number } },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.logout(req.user.jti, req.user.exp, res);
  }

  @Get('me')
  @UseGuards(AdminAuthGuard)
  me(@Req() req: Request & { user: { id: number; username: string; displayName: string; avatarUrl: string | null } }) {
    const { id, username, displayName, avatarUrl } = req.user;
    return { id, username, displayName, avatarUrl };
  }
}
