import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MarkdownBody } from '@/components/public/MarkdownBody';
import { SafeImage } from '@/components/public/SafeImage';
import { ViewCounter } from '@/components/public/ViewCounter';
import { apiServer, apiServerOrNull } from '@/lib/api-server';
import { renderMarkdown } from '@/lib/markdown';
import { formatSiteDateTime } from '@/lib/datetime';
import { buildAlternates } from '@/lib/seo';
import type { PostDetail, SiteSettings } from '@/lib/types';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await apiServerOrNull<PostDetail>(`/posts/${encodeURIComponent(slug)}`, {
    tags: ['posts', `post:${slug}`, 'settings'],
    revalidate: 60,
  });
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  if (!post) return { title: '请求的资源不存在' };
  const site = settings.siteUrl.replace(/\/$/, '');
  const title = post.seoTitle || post.title;
  const description = post.seoDescription || post.summary || settings.defaultSeoDescription || post.title;
  return {
    title,
    description,
    alternates: buildAlternates(`${site}/posts/${post.slug}`, settings.siteTitle),
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await apiServerOrNull<PostDetail>(`/posts/${encodeURIComponent(slug)}`, {
    tags: ['posts', `post:${slug}`, 'settings'],
    revalidate: 60,
  });
  if (!post) notFound();
  const { html, toc } = await renderMarkdown(post.contentMd);

  return (
    <article className="grid gap-8 lg:grid-cols-[1fr_220px]">
      <div>
        <ViewCounter slug={post.slug} />
        <h1 className="break-words text-3xl font-semibold">{post.title}</h1>
        <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-500">
          {post.publishedAt ? <time>{formatSiteDateTime(post.publishedAt)}</time> : null}
          <span>{post.viewCount} 阅读</span>
          {post.category ? <Link href={`/categories/${post.category.slug}`}>{post.category.name}</Link> : null}
        </div>
        {post.coverUrl ? (
          <SafeImage src={post.coverUrl} alt={post.title} className="mt-6 max-h-80 w-full rounded-xl object-cover" />
        ) : null}
        <div className="mt-8">
          <MarkdownBody html={html} />
        </div>
        <div className="mt-10 flex flex-col gap-2 text-sm">
          {post.prevPost ? <Link href={`/posts/${post.prevPost.slug}`}>上一篇：{post.prevPost.title}</Link> : null}
          {post.nextPost ? <Link href={`/posts/${post.nextPost.slug}`}>下一篇：{post.nextPost.title}</Link> : null}
        </div>
      </div>
      <aside className="text-sm">
        <h2 className="mb-2 font-semibold">目录</h2>
        {toc.length === 0 ? <p className="text-slate-500">无目录</p> : null}
        <ul className="space-y-1">
          {toc.map((item) => (
            <li key={item.id} className={item.level === 3 ? 'pl-3' : ''}>
              <a href={`#${item.id}`}>{item.text}</a>
            </li>
          ))}
        </ul>
      </aside>
    </article>
  );
}
