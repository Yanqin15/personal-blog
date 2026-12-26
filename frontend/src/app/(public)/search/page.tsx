import type { Metadata } from 'next';
import { Pagination } from '@/components/public/Pagination';
import { PostCard } from '@/components/public/PostCard';
import { apiServer } from '@/lib/api-server';
import { buildPageMetadata } from '@/lib/seo';
import type { Paginated, PostListItem, SiteSettings } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const site = settings.siteUrl.replace(/\/$/, '');
  return buildPageMetadata({
    title: `搜索 · ${settings.siteTitle}`,
    description: '搜索已发布文章',
    canonical: `${site}/search`,
    siteTitle: settings.siteTitle,
    siteUrl: site,
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q || '';
  const posts = await apiServer<Paginated<PostListItem>>(
    `/posts/search?q=${encodeURIComponent(q)}&page=${encodeURIComponent(sp.page || '1')}`,
    { cache: 'no-store' },
  );
  return (
    <div>
      <h1 className="text-2xl font-semibold">搜索</h1>
      <form className="mt-4 flex gap-2" action="/search">
        <Input name="q" defaultValue={q} placeholder="输入关键词" />
        <Button type="submit">搜索</Button>
      </form>
      <div className="mt-6 space-y-4">
        {q && posts.items.length === 0 ? <p className="text-muted-foreground">没有匹配的文章</p> : null}
        {posts.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <Pagination pagination={posts.pagination} basePath={`/search?q=${encodeURIComponent(q)}`} />
    </div>
  );
}
