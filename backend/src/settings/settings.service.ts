import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { triggerRevalidate, withRevalidate } from '../common/utils/revalidate.util';
import { isProductionEnv, isUnsafeProductionSiteUrl } from '../common/utils/production-env.util';

export type SocialLink = { name: string; url: string };

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.ensure();
  }

  async getPublic() {
    const row = await this.ensure();
    return this.toPublic(row);
  }

  async getAdmin() {
    return this.toAdmin(await this.ensure());
  }

  async update(input: {
    siteTitle?: string;
    siteSubtitle?: string | null;
    siteUrl?: string;
    defaultSeoDescription?: string | null;
    aboutContentMd?: string | null;
    footerText?: string | null;
    socialLinks?: SocialLink[];
  }) {
    const data: Prisma.SiteSettingUpdateInput = {};
    if (input.siteTitle !== undefined) data.siteTitle = input.siteTitle;
    if (input.siteSubtitle !== undefined) data.siteSubtitle = input.siteSubtitle;
    if (input.siteUrl !== undefined) {
      if (isProductionEnv() && isUnsafeProductionSiteUrl(input.siteUrl)) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: '生产环境站点 URL 必须是 https，且不能包含 localhost 或 127.0.0.1',
          details: null,
        });
      }
      data.siteUrl = input.siteUrl;
    }
    if (input.defaultSeoDescription !== undefined) data.defaultSeoDescription = input.defaultSeoDescription;
    if (input.aboutContentMd !== undefined) data.aboutContentMd = input.aboutContentMd;
    if (input.footerText !== undefined) data.footerText = input.footerText;
    if (input.socialLinks !== undefined) data.socialLinks = input.socialLinks as unknown as Prisma.InputJsonValue;
    const row = await this.prisma.siteSetting.update({ where: { id: 1 }, data });
    const cache = await triggerRevalidate(['settings', 'posts']);
    return withRevalidate(this.toAdmin(row) as unknown as Record<string, unknown>, cache);
  }

  async overview() {
    const [publishedCount, draftCount, archivedCount, views, recentPosts] = await Promise.all([
      this.prisma.post.count({ where: { status: 'published' } }),
      this.prisma.post.count({ where: { status: 'draft' } }),
      this.prisma.post.count({ where: { status: 'archived' } }),
      this.prisma.post.aggregate({ _sum: { viewCount: true } }),
      this.prisma.post.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          isPinned: true,
          viewCount: true,
          updatedAt: true,
          publishedAt: true,
        },
      }),
    ]);
    return {
      publishedCount,
      draftCount,
      archivedCount,
      totalViews: views._sum.viewCount ?? 0,
      recentPosts,
    };
  }

  private async ensure() {
    const fallbackUrl = process.env.DEFAULT_SITE_URL || 'http://localhost:3000';
    const row = await this.prisma.siteSetting.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        siteTitle: process.env.DEFAULT_SITE_TITLE || '个人技术博客',
        siteUrl: fallbackUrl,
        socialLinks: [],
      },
      update: {},
    });
    if (isProductionEnv() && isUnsafeProductionSiteUrl(row.siteUrl) && !isUnsafeProductionSiteUrl(fallbackUrl)) {
      return this.prisma.siteSetting.update({
        where: { id: 1 },
        data: { siteUrl: fallbackUrl },
      });
    }
    return row;
  }

  private toPublic(row: {
    siteTitle: string;
    siteSubtitle: string | null;
    siteUrl: string;
    defaultSeoDescription: string | null;
    aboutContentMd: string | null;
    footerText: string | null;
    socialLinks: Prisma.JsonValue;
  }) {
    return {
      siteTitle: row.siteTitle,
      siteSubtitle: row.siteSubtitle,
      siteUrl: row.siteUrl,
      defaultSeoDescription: row.defaultSeoDescription,
      aboutContentMd: row.aboutContentMd,
      footerText: row.footerText,
      socialLinks: row.socialLinks,
    };
  }

  private toAdmin(row: {
    id: number;
    siteTitle: string;
    siteSubtitle: string | null;
    siteUrl: string;
    defaultSeoDescription: string | null;
    aboutContentMd: string | null;
    footerText: string | null;
    socialLinks: Prisma.JsonValue;
    updatedAt: Date;
  }) {
    return { ...this.toPublic(row), id: row.id, updatedAt: row.updatedAt };
  }
}
