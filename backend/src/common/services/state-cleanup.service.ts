import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class StateCleanupService implements OnModuleInit {
  private readonly logger = new Logger(StateCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.cleanup();
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async handleCron() {
    await this.cleanup();
  }

  async cleanup() {
    const now = new Date();
    const revoked = await this.prisma.$executeRaw`
      DELETE FROM revoked_tokens WHERE expires_at <= ${now} LIMIT 2000
    `;
    const limits = await this.prisma.$executeRaw`
      DELETE FROM login_rate_limits WHERE expires_at <= ${now} LIMIT 2000
    `;
    const views = await this.prisma.$executeRaw`
      DELETE FROM post_view_dedups WHERE expires_at <= ${now} LIMIT 2000
    `;
    this.logger.log(
      JSON.stringify({
        event: 'state_cleanup',
        revoked,
        limits,
        views,
      }),
    );
  }
}
