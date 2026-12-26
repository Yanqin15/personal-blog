import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pagination } from '@/components/public/Pagination';
import { PostCard } from '@/components/public/PostCard';
import { apiServer, apiServerOrNull } from '@/lib/api-server';
import { buildPageMetadata } from '@/lib/seo';
import type { Paginated, PostListItem, SiteSettings, Taxonomy } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tag = await apiServerOrNull<Taxonomy>(`/tags/${encodeURIComponent(slug)}`, {
    tags: ['posts', 'taxonomies', 'settings'],
    revalidate: 60,
  });
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  if (!tag) return { title: '请求的资源不存在' };
  const site = settings.siteUrl.replace(/\/$/, '');
  return buildPageMetadata({
    title: `${tag.name} · ${settings.siteTitle}`,
    description: `${tag.name} 标签文章`,
    canonical: `${site}/tags/${tag.slug}`,
    siteTitle: settings.siteTitle,
    siteUrl: site,
  });
}

export default async function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const tag = await apiServerOrNull<Taxonomy>(`/tags/${encodeURIComponent(slug)}`, {
    tags: ['posts', 'taxonomies', 'settings'],
    revalidate: 60,
  });
  if (!tag) notFound();
  const posts = await apiServer<Paginated<PostListItem>>(
    `/posts?tagSlug=${encodeURIComponent(slug)}&page=${encodeURIComponent(sp.page || '1')}`,
    { tags: ['posts', 'taxonomies', 'settings'], revalidate: 60 },
  );
  return (
    <div>
      <h1 className="text-2xl font-semibold">#{tag.name}</h1>
      <div className="mt-6 space-y-4">
        {posts.items.length === 0 ? <p className="text-muted-foreground">该标签暂无已发布文章</p> : null}
        {posts.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <Pagination pagination={posts.pagination} basePath={`/tags/${slug}`} />
    </div>
  );
}
