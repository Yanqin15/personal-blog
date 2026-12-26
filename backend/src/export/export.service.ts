import { Injectable } from '@nestjs/common';
import { Archiver } from 'archiver';
import { stringify } from 'yaml';
import { PrismaService } from '../prisma/prisma.service';

// archiver 使用 export=，CommonJS 下用 require 取得工厂函数
// eslint-disable-next-line @typescript-eslint/no-require-imports
const archiver = require('archiver') as (format: 'zip', options?: { zlib?: { level: number } }) => Archiver;

type NamedFile = { base: string; id: number };

function sanitizeFilename(input: string): string {
  let cleaned = input || '';
  cleaned = cleaned.replace(/\.\./g, '');
  cleaned = cleaned.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '');
  cleaned = cleaned.replace(/^\.+/, '').replace(/\.+$/, '');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned || 'untitled';
}

function filenameBase(slug: string, title: string): string {
  const fromSlug = sanitizeFilename(slug);
  if (slug && fromSlug !== 'untitled') return fromSlug;
  return sanitizeFilename(title);
}

function uniqueFilenames(items: NamedFile[]): Map<number, string> {
  const used = new Set<string>();
  const result = new Map<number, string>();
  for (const item of items) {
    const base = sanitizeFilename(item.base);
    let candidate = base;
    if (used.has(candidate.toLowerCase())) {
      candidate = `${base}-${item.id}`;
    }
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base}-${item.id}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate.toLowerCase());
    result.set(item.id, candidate);
  }
  return result;
}

function withFrontmatter(data: Record<string, unknown>, body: string): string {
  return `---\n${stringify(data).trimEnd()}\n---\n\n${body || ''}`;
}

function jsonFile(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  async createArchive(): Promise<Archiver> {
    const [posts, categories, tags, settings] = await Promise.all([
      this.prisma.post.findMany({
        where: { status: { in: ['draft', 'published', 'archived'] } },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          title: true,
          slug: true,
          summary: true,
          contentMd: true,
          coverUrl: true,
          status: true,
          isPinned: true,
          viewCount: true,
          seoTitle: true,
          seoDescription: true,
          publishedAt: true,
          createdAt: true,
          updatedAt: true,
          category: { select: { name: true, slug: true } },
          postTags: { select: { tag: { select: { name: true, slug: true } } } },
        },
      }),
      this.prisma.category.findMany({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          name: true,
          slug: true,
          description: true,
          sortOrder: true,
        },
      }),
      this.prisma.tag.findMany({
        orderBy: { id: 'asc' },
        select: { name: true, slug: true },
      }),
      this.prisma.siteSetting.findUnique({
        where: { id: 1 },
        select: {
          siteTitle: true,
          siteSubtitle: true,
          siteUrl: true,
          defaultSeoDescription: true,
          aboutContentMd: true,
          footerText: true,
          socialLinks: true,
        },
      }),
    ]);

    const archive = archiver('zip', { zlib: { level: 9 } });
    const names = uniqueFilenames(
      posts.map((post) => ({ base: filenameBase(post.slug, post.title), id: post.id })),
    );
    const counts = { draft: 0, published: 0, archived: 0 };
    for (const post of posts) {
      counts[post.status] += 1;
    }

    const siteTitle = settings?.siteTitle || '';
    const exportedAt = new Date().toISOString();
    const readme = [
      '# 站点导出',
      '',
      `- 导出时间: ${exportedAt}`,
      `- 站点名: ${siteTitle}`,
      `- 文章总数: ${posts.length}`,
      `- 草稿: ${counts.draft}`,
      `- 已发布: ${counts.published}`,
      `- 已归档: ${counts.archived}`,
      '',
    ].join('\n');

    archive.append(readme, { name: 'README-EXPORT.md' });
    archive.append(
      jsonFile({
        siteTitle: settings?.siteTitle ?? '',
        siteSubtitle: settings?.siteSubtitle ?? null,
        siteUrl: settings?.siteUrl ?? '',
        defaultSeoDescription: settings?.defaultSeoDescription ?? null,
        aboutContentMd: settings?.aboutContentMd ?? null,
        footerText: settings?.footerText ?? null,
        socialLinks: settings?.socialLinks ?? [],
      }),
      { name: 'site-settings.json' },
    );
    archive.append(jsonFile({ categories, tags }), { name: 'taxonomies.json' });

    for (const post of posts) {
      const filename = `${names.get(post.id)}.md`;
      const markdown = withFrontmatter(
        {
          id: post.id,
          title: post.title,
          slug: post.slug,
          status: post.status,
          summary: post.summary,
          coverUrl: post.coverUrl,
          isPinned: post.isPinned,
          viewCount: post.viewCount,
          seoTitle: post.seoTitle,
          seoDescription: post.seoDescription,
          publishedAt: post.publishedAt?.toISOString() ?? null,
          createdAt: post.createdAt.toISOString(),
          updatedAt: post.updatedAt.toISOString(),
          category: post.category,
          tags: post.postTags.map((row) => row.tag),
        },
        post.contentMd,
      );
      archive.append(markdown, { name: `posts/${post.status}/${filename}` });
    }

    return archive;
  }
}
