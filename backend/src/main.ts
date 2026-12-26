import './load-env';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { assertProductionEnv } from './common/utils/production-env.util';

function assertStartupEnv() {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const revalidateSecret = (process.env.REVALIDATE_SECRET || '').trim();
  const jwtSecret = process.env.JWT_SECRET || '';
  if (!databaseUrl) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  if (!revalidateSecret) {
    console.error('REVALIDATE_SECRET is required');
    process.exit(1);
  }
  if (jwtSecret.length < 32) {
    console.error('JWT_SECRET must be at least 32 characters');
    process.exit(1);
  }
  assertProductionEnv();
}

function parseTrustedProxies(): false | string[] {
  const raw = (process.env.TRUSTED_PROXIES ?? '').trim();
  if (!raw) return false;
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length ? list : false;
}

async function bootstrap() {
  assertStartupEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', parseTrustedProxies());
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      exceptionFactory: (errors) => {
        return new BadRequestException({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: '请求参数不合法',
          details: errors.map((e) => ({
            property: e.property,
            constraints: e.constraints,
          })),
        });
      },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());
  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');
}

bootstrap();
