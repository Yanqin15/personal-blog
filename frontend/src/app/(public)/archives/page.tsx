import type { Metadata } from 'next';
import Link from 'next/link';
import { apiServer } from '@/lib/api-server';
import { buildPageMetadata } from '@/lib/seo';
import type { ArchivesResponse, SiteSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const site = settings.siteUrl.replace(/\/$/, '');
  return buildPageMetadata({
    title: `归档 · ${settings.siteTitle}`,
    description: '按时间归档的已发布文章',
    canonical: `${site}/archives`,
    siteTitle: settings.siteTitle,
    siteUrl: site,
  });
}

export default async function ArchivesPage() {
  const data = await apiServer<ArchivesResponse>('/posts/archives', {
    tags: ['posts', 'taxonomies'],
    revalidate: 60,
  });

  return (
    <div className="max-w-full overflow-x-hidden">
      <h1 className="text-2xl font-semibold">归档</h1>
      <p className="mt-2 text-sm text-muted-foreground">共 {data.total} 篇</p>
      {data.total === 0 ? <p className="mt-6 text-muted-foreground">暂无已发布文章</p> : null}
      <div className="mt-6 space-y-8">
        {data.years.map((year) => (
          <section key={year.year}>
            <h2 className="text-xl font-semibold">
              {year.year} · {year.count}
            </h2>
            <ul className="mt-3 space-y-2">
              {year.posts.map((post) => (
                <li key={post.id} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                  <time className="shrink-0 text-sm text-muted-foreground">{post.monthDay}</time>
                  <Link href={`/posts/${post.slug}`} className="min-w-0 break-words">
                    {post.title}
                  </Link>
                  {post.category ? (
                    <Link href={`/categories/${post.category.slug}`} className="text-sm text-muted-foreground">
                      {post.category.name}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
