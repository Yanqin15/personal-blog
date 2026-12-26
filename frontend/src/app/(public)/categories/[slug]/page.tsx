import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pagination } from '@/components/public/Pagination';
import { PostCard } from '@/components/public/PostCard';
import { apiServer, apiServerOrNull } from '@/lib/api-server';
import { buildAlternates } from '@/lib/seo';
import type { Paginated, PostListItem, SiteSettings, Taxonomy } from '@/lib/types';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cat = await apiServerOrNull<Taxonomy>(`/categories/${encodeURIComponent(slug)}`, {
    tags: ['posts', 'taxonomies', 'settings'],
    revalidate: 60,
  });
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  if (!cat) return { title: '请求的资源不存在' };
  const site = settings.siteUrl.replace(/\/$/, '');
  return {
    title: `${cat.name} · ${settings.siteTitle}`,
    description: cat.description || `${cat.name} 分类文章`,
    alternates: buildAlternates(`${site}/categories/${cat.slug}`, settings.siteTitle),
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const cat = await apiServerOrNull<Taxonomy>(`/categories/${encodeURIComponent(slug)}`, {
    tags: ['posts', 'taxonomies', 'settings'],
    revalidate: 60,
  });
  if (!cat) notFound();
  const posts = await apiServer<Paginated<PostListItem>>(
    `/posts?categorySlug=${encodeURIComponent(slug)}&page=${encodeURIComponent(sp.page || '1')}`,
    { tags: ['posts', 'taxonomies', 'settings'], revalidate: 60 },
  );
  return (
    <div>
      <h1 className="text-2xl font-semibold">{cat.name}</h1>
      {cat.description ? <p className="mt-2 text-slate-500">{cat.description}</p> : null}
      <div className="mt-6 space-y-4">
        {posts.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <Pagination pagination={posts.pagination} basePath={`/categories/${slug}`} />
    </div>
  );
}
