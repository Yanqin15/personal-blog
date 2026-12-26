import { Injectable } from '@nestjs/common';
import { PostStatus, Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors';
import { excerptFromMarkdown, escapeLike } from '../common/utils/markdown-text.util';
import { isValidSlug, suggestSlugFromTitle } from '../common/utils/slug.util';
import { parsePage, parsePageSize, paginate } from '../common/utils/pagination.util';
import { triggerRevalidate, withRevalidate } from '../common/utils/revalidate.util';
import { getClientIp } from '../common/utils/client-ip.util';
import { ViewDedupService } from './view-dedup.service';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

const listSelect = {
  id: true,
  title: true,
  slug: true,
  summary: true,
  coverUrl: true,
  status: true,
  isPinned: true,
  viewCount: true,
  publishedAt: true,
  updatedAt: true,
  createdAt: true,
  category: { select: { id: true, name: true, slug: true } },
  postTags: { select: { tag: { select: { id: true, name: true, slug: true } } } },
} satisfies Prisma.PostSelect;

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly views: ViewDedupService,
  ) {}

  async listPublic(query: {
    page?: unknown;
    pageSize?: unknown;
    categorySlug?: string;
    tagSlug?: string;
    sort?: string;
  }) {
    const page = parsePage(query.page);
    const pageSize = parsePageSize(query.pageSize);
    const where: Prisma.PostWhereInput = { status: 'published' };
    if (query.categorySlug) where.category = { slug: query.categorySlug };
    if (query.tagSlug) where.postTags = { some: { tag: { slug: query.tagSlug } } };
    const total = await this.prisma.post.count({ where });
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const skip = (page - 1) * pageSize;
    const latest = query.sort === 'latest';
    const rows =
      totalPages > 0 && page > totalPages
        ? []
        : await this.prisma.post.findMany({
            where,
            select: listSelect,
            orderBy: latest
              ? [{ publishedAt: 'desc' }, { id: 'desc' }]
              : [{ isPinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
            skip,
            take: pageSize,
          });
    return paginate(rows.map((r) => this.toListItem(r)), page, pageSize, total);
  }

  async archives() {
    const tz = process.env.SITE_TIMEZONE || 'Asia/Shanghai';
    const rows = await this.prisma.post.findMany({
      where: { status: 'published', publishedAt: { not: null } },
      select: {
        id: true,
        title: true,
        slug: true,
        publishedAt: true,
        category: { select: { id: true, name: true, slug: true } },
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    const yearsMap = new Map<
      number,
      {
        year: number;
        count: number;
        posts: Array<{
          id: number;
          title: string;
          slug: string;
          publishedAt: Date;
          monthDay: string;
          category: { id: number; name: string; slug: string } | null;
        }>;
      }
    >();
    for (const row of rows) {
      if (!row.publishedAt) continue;
      const local = dayjs(row.publishedAt).tz(tz);
      const year = local.year();
      let bucket = yearsMap.get(year);
      if (!bucket) {
        bucket = { year, count: 0, posts: [] };
        yearsMap.set(year, bucket);
      }
      bucket.posts.push({
        id: row.id,
        title: row.title,
        slug: row.slug,
        publishedAt: row.publishedAt,
        monthDay: local.format('MM-DD'),
        category: row.category,
      });
      bucket.count += 1;
    }
    const years = [...yearsMap.values()].sort((a, b) => b.year - a.year);
    return { total: rows.length, years };
  }

  async search(query: { q?: string; page?: unknown; pageSize?: unknown }) {
    const page = parsePage(query.page);
    const pageSize = parsePageSize(query.pageSize);
    const q = (query.q ?? '').trim();
    if (!q) return paginate([], page, pageSize, 0);
    if (q.length > 100) throw Errors.validation('搜索关键词不能超过 100 字');
    const escaped = escapeLike(q);
    const like = `%${escaped}%`;
    const countRows = await this.prisma.$queryRaw<Array<{ total: bigint | number }>>`
      SELECT COUNT(*) AS total
      FROM posts
      WHERE status = 'published'
        AND (
          title LIKE ${like} ESCAPE '\\\\'
          OR summary LIKE ${like} ESCAPE '\\\\'
          OR content_md LIKE ${like} ESCAPE '\\\\'
        )
    `;
    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const skip = (page - 1) * pageSize;
    const idRows =
      totalPages > 0 && page > totalPages
        ? []
        : await this.prisma.$queryRaw<Array<{ id: bigint | number }>>`
            SELECT id
            FROM posts
            WHERE status = 'published'
              AND (
                title LIKE ${like} ESCAPE '\\\\'
                OR summary LIKE ${like} ESCAPE '\\\\'
                OR content_md LIKE ${like} ESCAPE '\\\\'
              )
            ORDER BY
              CASE
                WHEN title LIKE ${like} ESCAPE '\\\\' THEN 3
                WHEN summary LIKE ${like} ESCAPE '\\\\' THEN 2
                ELSE 1
              END DESC,
              published_at DESC,
              id DESC
            LIMIT ${pageSize} OFFSET ${skip}
          `;
    const ids = idRows.map((r) => Number(r.id));
    const full = ids.length
      ? await this.prisma.post.findMany({ where: { id: { in: ids } }, select: listSelect })
      : [];
    const byId = new Map(full.map((p) => [p.id, p]));
    const items = ids.map((id) => byId.get(id)).filter((row): row is NonNullable<typeof row> => Boolean(row)).map((r) => this.toListItem(r));
    return paginate(items, page, pageSize, total);
  }

  async getPublicBySlug(slug: string) {
    const post = await this.prisma.post.findFirst({
      where: { slug, status: 'published' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        author: { select: { id: true, displayName: true, avatarUrl: true } },
        postTags: { select: { tag: { select: { id: true, name: true, slug: true } } } },
      },
    });
    if (!post || !post.publishedAt) throw Errors.notFound();
    const prevPost = await this.prisma.post.findFirst({
      where: {
        status: 'published',
        OR: [
          { publishedAt: { lt: post.publishedAt } },
          { publishedAt: post.publishedAt, id: { lt: post.id } },
        ],
      },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      select: { title: true, slug: true },
    });
    const nextPost = await this.prisma.post.findFirst({
      where: {
        status: 'published',
        OR: [
          { publishedAt: { gt: post.publishedAt } },
          { publishedAt: post.publishedAt, id: { gt: post.id } },
        ],
      },
      orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
      select: { title: true, slug: true },
    });
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      summary: post.summary,
      contentMd: post.contentMd,
      coverUrl: post.coverUrl,
      viewCount: post.viewCount,
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
      seoTitle: post.seoTitle,
      seoDescription: post.seoDescription,
      category: post.category,
      tags: post.postTags.map((pt) => pt.tag),
      author: post.author,
      prevPost,
      nextPost,
    };
  }

  async recordView(slug: string, req: Request, res: Response) {
    const post = await this.prisma.post.findFirst({
      where: { slug, status: 'published' },
      select: { id: true, viewCount: true },
    });
    if (!post) throw Errors.notFound();

    const clientIp = getClientIp(req);
    const ua = String(req.headers['user-agent'] || '');
    const ipUaHash = this.views.hashIpUa(clientIp, ua);
    const existingVid = typeof req.cookies?.blog_vid === 'string' ? req.cookies.blog_vid : '';
    let counted = false;

    if (existingVid) {
      const vKey = `${post.id}:v:${existingVid}`;
      counted = await this.views.tryRemember(vKey);
    } else {
      const ipKey = `${post.id}:ip:${ipUaHash}`;
      const firstIp = await this.views.tryRemember(ipKey);
      if (firstIp) {
        const newVid = this.views.newVid();
        await this.views.tryRemember(`${post.id}:v:${newVid}`);
        res.cookie('blog_vid', newVid, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 2592000 * 1000,
          secure: String(process.env.COOKIE_SECURE).toLowerCase() === 'true',
        });
        counted = true;
      }
    }

    let viewCount = post.viewCount;
    if (counted) {
      const updated = await this.prisma.post.update({
        where: { id: post.id },
        data: { viewCount: { increment: 1 } },
        select: { viewCount: true },
      });
      viewCount = updated.viewCount;
    }
    return { viewCount, counted };
  }

  async sitemapData() {
    const posts = await this.prisma.post.findMany({
      where: { status: 'published' },
      select: { slug: true, updatedAt: true, publishedAt: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    });
    const categories = await this.prisma.category.findMany({
      select: { slug: true, updatedAt: true },
    });
    const tags = await this.prisma.tag.findMany({
      select: { slug: true, updatedAt: true },
    });
    return { posts, categories, tags };
  }

  async listAdmin(query: { page?: unknown; pageSize?: unknown; status?: string; keyword?: string }) {
    const page = parsePage(query.page);
    const pageSize = parsePageSize(query.pageSize, 10, 50);
    const where: Prisma.PostWhereInput = {};
    if (query.status && ['draft', 'published', 'archived'].includes(query.status)) {
      where.status = query.status as PostStatus;
    }
    if (query.keyword?.trim()) {
      where.title = { contains: query.keyword.trim() };
    }
    const total = await this.prisma.post.count({ where });
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const rows =
      totalPages > 0 && page > totalPages
        ? []
        : await this.prisma.post.findMany({
            where,
            select: listSelect,
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
            skip: (page - 1) * pageSize,
            take: pageSize,
          });
    return paginate(rows.map((r) => this.toListItem(r)), page, pageSize, total);
  }

  async getAdmin(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        postTags: { select: { tagId: true, tag: { select: { id: true, name: true, slug: true } } } },
      },
    });
    if (!post) throw Errors.notFound();
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      summary: post.summary,
      contentMd: post.contentMd,
      coverUrl: post.coverUrl,
      status: post.status,
      isPinned: post.isPinned,
      viewCount: post.viewCount,
      categoryId: post.categoryId,
      category: post.category,
      seoTitle: post.seoTitle,
      seoDescription: post.seoDescription,
      version: post.version,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      tagIds: post.postTags.map((pt) => pt.tagId),
      tags: post.postTags.map((pt) => pt.tag),
    };
  }

  async create(authorId: number, input: PostWriteInput) {
    const title = (input.title ?? '').trim();
    const contentMd = input.contentMd ?? '';
    let slug = (input.slug ?? '').trim();
    if (!slug) slug = suggestSlugFromTitle(title || 'untitled');
    if (!isValidSlug(slug, 120)) throw Errors.validation('slug 不合法');
    const status = (input.status as PostStatus) || 'draft';
    if (status === 'published' && (!title || !slug || !contentMd.trim())) {
      throw Errors.validation('发布时标题、slug 与正文不能为空');
    }
    const tagIds = input.tagIds?.length ? [...new Set(input.tagIds)] : [];
    const summary = (input.summary ?? '').trim() || excerptFromMarkdown(contentMd, 160);
    try {
      const post = await this.prisma.$transaction(async (tx) => {
        const created = await tx.post.create({
          data: {
            title,
            slug,
            summary,
            contentMd,
            coverUrl: input.coverUrl || null,
            status,
            isPinned: Boolean(input.isPinned),
            categoryId: input.categoryId ?? null,
            authorId,
            seoTitle: input.seoTitle || null,
            seoDescription: input.seoDescription || null,
            publishedAt: status === 'published' ? new Date() : null,
          },
        });
        if (tagIds.length) {
          await tx.postTag.createMany({
            data: tagIds.map((tagId) => ({ postId: created.id, tagId })),
          });
        }
        return created;
      });
      const cache = await this.revalidatePost(post.slug);
      return withRevalidate(await this.getAdmin(post.id) as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowWrite(e);
    }
  }

  async update(id: number, input: PostWriteInput & { version: number }) {
    if (!input.version) throw Errors.validation('缺少 version');
    const existing = await this.prisma.post.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    const title = input.title !== undefined ? input.title.trim() : existing.title;
    const contentMd = input.contentMd !== undefined ? input.contentMd : existing.contentMd;
    const slug = input.slug !== undefined ? input.slug.trim() : existing.slug;
    if (!isValidSlug(slug, 120)) throw Errors.validation('slug 不合法');
    const status = (input.status as PostStatus) || existing.status;
    if (status === 'published' && (!title || !slug || !contentMd.trim())) {
      throw Errors.validation('发布时标题、slug 与正文不能为空');
    }
    const tagIds = input.tagIds ? [...new Set(input.tagIds)] : undefined;
    const summary =
      input.summary !== undefined
        ? input.summary.trim() || excerptFromMarkdown(contentMd, 160)
        : existing.summary;
    let publishedAt = existing.publishedAt;
    if (status === 'published' && !existing.publishedAt) publishedAt = new Date();

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.post.updateMany({
          where: { id, version: input.version },
          data: {
            title,
            slug,
            summary,
            contentMd,
            coverUrl: input.coverUrl === undefined ? existing.coverUrl : input.coverUrl || null,
            status,
            isPinned: input.isPinned === undefined ? existing.isPinned : Boolean(input.isPinned),
            categoryId: input.categoryId === undefined ? existing.categoryId : input.categoryId,
            seoTitle: input.seoTitle === undefined ? existing.seoTitle : input.seoTitle || null,
            seoDescription:
              input.seoDescription === undefined ? existing.seoDescription : input.seoDescription || null,
            publishedAt,
            version: { increment: 1 },
          },
        });
        if (updated.count === 0) {
          const still = await tx.post.findUnique({ where: { id } });
          if (!still) throw Errors.notFound();
          throw Errors.versionConflict();
        }
        if (tagIds) {
          await tx.postTag.deleteMany({ where: { postId: id } });
          if (tagIds.length) {
            await tx.postTag.createMany({
              data: tagIds.map((tagId) => ({ postId: id, tagId })),
            });
          }
        }
        return tx.post.findUniqueOrThrow({ where: { id } });
      });
      const tags = ['posts', `post:${existing.slug}`, `post:${result.slug}`, 'taxonomies', 'sitemap'];
      const cache = await triggerRevalidate(tags);
      return withRevalidate((await this.getAdmin(id)) as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowWrite(e);
    }
  }

  async patchStatus(id: number, input: { status?: PostStatus; isPinned?: boolean; version?: number }) {
    const existing = await this.prisma.post.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    if (input.version !== undefined && input.version !== existing.version) {
      throw Errors.versionConflict();
    }
    const nextStatus = input.status ?? existing.status;
    if (nextStatus === 'published') {
      if (!existing.title.trim() || !existing.slug.trim() || !existing.contentMd.trim()) {
        throw Errors.validation('空草稿不能发布，请先补全标题、slug 与正文');
      }
    }
    const publishedAt =
      nextStatus === 'published' && !existing.publishedAt ? new Date() : existing.publishedAt;
    const where: Prisma.PostWhereInput = { id };
    if (input.version !== undefined) where.version = input.version;
    const updated = await this.prisma.post.updateMany({
      where: where as Prisma.PostWhereUniqueInput & { version?: number },
      data: {
        status: nextStatus,
        isPinned: input.isPinned === undefined ? existing.isPinned : Boolean(input.isPinned),
        publishedAt,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      const still = await this.prisma.post.findUnique({ where: { id } });
      if (!still) throw Errors.notFound();
      throw Errors.versionConflict();
    }
    const cache = await this.revalidatePost(existing.slug);
    return withRevalidate((await this.getAdmin(id)) as unknown as Record<string, unknown>, cache);
  }

  async remove(id: number) {
    const existing = await this.prisma.post.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    await this.prisma.post.delete({ where: { id } });
    const cache = await this.revalidatePost(existing.slug);
    return withRevalidate({ ok: true }, cache);
  }

  private async revalidatePost(slug: string) {
    return triggerRevalidate(['posts', `post:${slug}`, 'taxonomies', 'sitemap']);
  }

  private toListItem(r: {
    id: number;
    title: string;
    slug: string;
    summary: string;
    coverUrl: string | null;
    status: PostStatus;
    isPinned: boolean;
    viewCount: number;
    publishedAt: Date | null;
    updatedAt: Date;
    createdAt: Date;
    category: { id: number; name: string; slug: string } | null;
    postTags: { tag: { id: number; name: string; slug: string } }[];
  }) {
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      summary: r.summary,
      coverUrl: r.coverUrl,
      status: r.status,
      isPinned: r.isPinned,
      viewCount: r.viewCount,
      publishedAt: r.publishedAt,
      updatedAt: r.updatedAt,
      createdAt: r.createdAt,
      category: r.category,
      tags: r.postTags.map((pt) => pt.tag),
    };
  }

  private rethrowWrite(e: unknown): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = Array.isArray(e.meta?.target) ? e.meta.target.join(',') : String(e.meta?.target ?? '');
      if (target.includes('slug')) throw Errors.slugConflict();
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
      throw Errors.validation('请求参数不合法');
    }
    throw e;
  }
}

export type PostWriteInput = {
  title?: string;
  slug?: string;
  summary?: string;
  contentMd?: string;
  coverUrl?: string | null;
  status?: string;
  isPinned?: boolean;
  categoryId?: number | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  tagIds?: number[];
};
