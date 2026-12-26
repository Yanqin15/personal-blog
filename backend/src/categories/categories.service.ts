import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors';
import { isValidSlug, slugifyAscii } from '../common/utils/slug.util';
import { triggerRevalidate, withRevalidate } from '../common/utils/revalidate.util';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic() {
    const rows = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { posts: { where: { status: 'published' } } } } },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      sortOrder: c.sortOrder,
      publishedPostCount: c._count.posts,
    }));
  }

  async getPublicBySlug(slug: string) {
    const c = await this.prisma.category.findUnique({
      where: { slug },
      include: { _count: { select: { posts: { where: { status: 'published' } } } } },
    });
    if (!c) throw Errors.notFound();
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      sortOrder: c.sortOrder,
      publishedPostCount: c._count.posts,
    };
  }

  async listAdmin() {
    const rows = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: {
        _count: { select: { posts: true } },
      },
    });
    const published = await this.prisma.post.groupBy({
      by: ['categoryId'],
      where: { status: 'published', categoryId: { not: null } },
      _count: { _all: true },
    });
    const pubMap = new Map(published.map((p) => [p.categoryId, p._count._all]));
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      sortOrder: c.sortOrder,
      publishedPostCount: pubMap.get(c.id) ?? 0,
      totalPostCount: c._count.posts,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
  }

  async create(input: { name: string; slug?: string; description?: string | null; sortOrder?: number }) {
    const slug = this.resolveSlug(input.slug, input.name);
    try {
      const row = await this.prisma.category.create({
        data: {
          name: input.name.trim(),
          slug,
          description: input.description ?? null,
          sortOrder: input.sortOrder ?? 0,
        },
      });
      const cache = await triggerRevalidate(['taxonomies']);
      return withRevalidate(row as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowUnique(e);
    }
  }

  async update(
    id: number,
    input: { name?: string; slug?: string; description?: string | null; sortOrder?: number },
  ) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw Errors.notFound();
    const data: Prisma.CategoryUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.slug !== undefined) {
      if (!isValidSlug(input.slug, 50)) throw Errors.validation('分类 slug 不合法');
      data.slug = input.slug;
    }
    if (input.description !== undefined) data.description = input.description;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    try {
      const row = await this.prisma.category.update({ where: { id }, data });
      const cache = await triggerRevalidate(['taxonomies', 'posts', 'sitemap']);
      return withRevalidate(row as unknown as Record<string, unknown>, cache);
    } catch (e) {
      this.rethrowUnique(e);
    }
  }

  async remove(id: number) {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { posts: true } } },
    });
    if (!existing) throw Errors.notFound();
    if (existing._count.posts > 0) throw Errors.categoryNotEmpty(existing._count.posts);
    try {
      await this.prisma.category.delete({ where: { id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        const count = await this.prisma.post.count({ where: { categoryId: id } });
        throw Errors.categoryNotEmpty(count);
      }
      throw e;
    }
    const cache = await triggerRevalidate(['taxonomies']);
    return withRevalidate({ ok: true }, cache);
  }

  private resolveSlug(slug: string | undefined, name: string): string {
    const value = slug?.trim() || slugifyAscii(name);
    if (!value || !isValidSlug(value, 50)) {
      throw Errors.validation('分类 slug 不合法，中文名请手动提供 ASCII slug');
    }
    return value;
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
