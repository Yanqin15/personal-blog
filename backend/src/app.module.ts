import './load-env';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { resolve } from 'path';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { StateCleanupService } from './common/services/state-cleanup.service';
import { HealthController } from './health.controller';
import { PostsModule } from './posts/posts.module';
import { PrismaModule } from './prisma/prisma.module';
import { SettingsModule } from './settings/settings.module';
import { SitemapController } from './sitemap.controller';
import { TagsModule } from './tags/tags.module';
import { ExportModule } from './export/export.module';
import { UploadsModule } from './uploads/uploads.module';

const uploadRoot = resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: uploadRoot,
      serveRoot: '/uploads',
      exclude: ['/api/(.*)'],
      serveStaticOptions: {
        index: false,
        dotfiles: 'ignore',
        maxAge: '30d',
        immutable: true,
        setHeaders: (res) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Content-Security-Policy', "default-src 'none'");
        },
      },
    }),
    PrismaModule,
    AuthModule,
    SettingsModule,
    CategoriesModule,
    TagsModule,
    PostsModule,
    UploadsModule,
    ExportModule,
  ],
  controllers: [HealthController, SitemapController],
  providers: [StateCleanupService],
})
export class AppModule {}
