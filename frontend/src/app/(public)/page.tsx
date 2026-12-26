import type { Metadata } from 'next';
import { Pagination } from '@/components/public/Pagination';
import { PostCard } from '@/components/public/PostCard';
import { apiServer } from '@/lib/api-server';
import { buildPageMetadata } from '@/lib/seo';
import type { Paginated, PostListItem, SiteSettings, Taxonomy } from '@/lib/types';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const site = settings.siteUrl.replace(/\/$/, '');
  return buildPageMetadata({
    title: settings.siteTitle,
    description: settings.defaultSeoDescription || settings.siteSubtitle || settings.siteTitle,
    canonical: `${site}/`,
    siteTitle: settings.siteTitle,
    siteUrl: site,
  });
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = sp.page || '1';
  const [posts, categories, tags] = await Promise.all([
    apiServer<Paginated<PostListItem>>(`/posts?page=${encodeURIComponent(page)}`, {
      tags: ['posts', 'taxonomies', 'settings'],
      revalidate: 60,
    }),
    apiServer<Taxonomy[]>('/categories', { tags: ['posts', 'taxonomies', 'settings'], revalidate: 60 }),
    apiServer<Taxonomy[]>('/tags', { tags: ['posts', 'taxonomies', 'settings'], revalidate: 60 }),
  ]);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_240px]">
      <section className="space-y-4">
        {posts.items.length === 0 ? <p className="text-muted-foreground">暂无已发布文章</p> : null}
        {posts.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
        <Pagination pagination={posts.pagination} basePath="/" />
      </section>
      <aside className="space-y-6 text-sm">
        <div>
          <h2 className="mb-2 font-semibold">分类</h2>
          <ul className="space-y-1">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/categories/${c.slug}`}>
                  {c.name} ({c.publishedPostCount})
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-2 font-semibold">标签</h2>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <Link key={t.id} href={`/tags/${t.slug}`} className="rounded bg-muted px-2 py-0.5 text-muted-foreground">
                {t.name}
              </Link>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
