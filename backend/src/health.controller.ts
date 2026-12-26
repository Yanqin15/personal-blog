import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch (err) {
      this.logger.error(err);
      throw new ServiceUnavailableException({
        statusCode: 503,
        code: 'SERVICE_UNAVAILABLE',
        message: '数据库不可用',
        details: null,
      });
    }
  }
}
