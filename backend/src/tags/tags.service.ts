import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors';
import { isValidSlug, slugifyAscii } from '../common/utils/slug.util';
import { triggerRevalidate, withRevalidate } from '../common/utils/revalidate.util';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic() {
    const tags = await this.prisma.tag.findMany({ orderBy: { id: 'asc' } });
    const counts = await this.prisma.postTag.groupBy({
      by: ['tagId'],
      where: { post: { status: 'published' } },
      _count: { _all: true },
    });
    const map = new Map(counts.map((c) => [c.tagId, c._count._all]));
    return tags
      .map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        publishedPostCount: map.get(t.id) ?? 0,
      }))
      .sort((a, b) => b.publishedPostCount - a.publishedPostCount || a.id - b.id);
  }

  async getPublicBySlug(slug: string) {
    const t = await this.prisma.tag.findUnique({ where: { slug } });
    if (!t) throw Errors.notFound();
    const publishedPostCount = await this.prisma.postTag.count({
      where: { tagId: t.id, post: { status: 'published' } },
    });
    return { id: t.id, name: t.name, slug: t.slug, publishedPostCount };
  }

  async listAdmin() {
    const tags = await this.prisma.tag.findMany({
      orderBy: { id: 'asc' },
      include: { _count: { select: { postTags: true } } },
    });
    const published = await this.prisma.postTag.groupBy({
      by: ['tagId'],
      where: { post: { status: 'published' } },
      _count: { _all: true },
    });
    const map = new Map(published.map((c) => [c.tagId, c._count._all]));
    return tags.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      publishedPostCount: map.get(t.id) ?? 0,
      totalPostCount: t._count.postTags,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
  }

  async create(input: { name: string; slug?: string }) {
    const slug = this.resolveSlug(input.slug, input.name);
    try {
      const row = await this.prisma.tag.create({
        data: { name: input.name.trim(), slug },
      });
      const cache = await triggerRevalidate(['taxonomies']);
      return withRevalidate(row as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowUnique(e);
    }
  }

  async update(id: number, input: { name?: string; slug?: string }) {
    const existing = await this.prisma.tag.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    const data: Prisma.TagUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.slug !== undefined) {
      if (!isValidSlug(input.slug, 50)) throw Errors.validation('标签 slug 不合法');
      data.slug = input.slug;
    }
    try {
      const row = await this.prisma.tag.update({ where: { id }, data });
      const cache = await triggerRevalidate(['taxonomies', 'posts', 'sitemap']);
      return withRevalidate(row as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowUnique(e);
    }
  }

  async remove(id: number) {
    const existing = await this.prisma.tag.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    await this.prisma.$transaction([
      this.prisma.postTag.deleteMany({ where: { tagId: id } }),
      this.prisma.tag.delete({ where: { id } }),
    ]);
    const cache = await triggerRevalidate(['taxonomies', 'posts']);
    return withRevalidate({ ok: true }, cache);
  }

  private resolveSlug(slug: string | undefined, name: string): string {
    if (slug?.trim()) {
      if (!isValidSlug(slug.trim(), 50)) throw Errors.validation('标签 slug 不合法');
      return slug.trim();
    }
    const generated = slugifyAscii(name);
    if (!generated) throw Errors.validation('中文标签名必须提供 slug');
    if (!isValidSlug(generated, 50)) throw Errors.validation('标签 slug 不合法');
    return generated;
  }

  private rethrowUnique(e: unknown): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = String(e.meta?.target ?? '');
      if (target.includes('slug')) throw Errors.slugConflict();
      throw Errors.nameConflict();
    }
    throw e;
  }
}
