import type { Metadata } from 'next';
import { Pagination } from '@/components/public/Pagination';
import { PostCard } from '@/components/public/PostCard';
import { apiServer } from '@/lib/api-server';
import { buildAlternates } from '@/lib/seo';
import type { Paginated, PostListItem, SiteSettings } from '@/lib/types';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const site = settings.siteUrl.replace(/\/$/, '');
  return {
    title: `搜索 · ${settings.siteTitle}`,
    description: '搜索已发布文章',
    alternates: buildAlternates(`${site}/search`, settings.siteTitle),
  };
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
        <input
          name="q"
          defaultValue={q}
          className="w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-ink-800"
          placeholder="输入关键词"
        />
        <button className="rounded bg-slate-900 px-4 py-2 text-white dark:bg-slate-100 dark:text-slate-900" type="submit">
          搜索
        </button>
      </form>
      <div className="mt-6 space-y-4">
        {q && posts.items.length === 0 ? <p className="text-slate-500">没有匹配的文章</p> : null}
        {posts.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <Pagination pagination={posts.pagination} basePath={`/search?q=${encodeURIComponent(q)}`} />
    </div>
  );
}
