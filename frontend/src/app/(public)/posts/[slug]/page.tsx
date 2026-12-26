import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MarkdownBody } from '@/components/public/MarkdownBody';
import { SafeImage } from '@/components/public/SafeImage';
import { TableOfContents } from '@/components/public/TableOfContents';
import { ViewCounter } from '@/components/public/ViewCounter';
import { apiServer, apiServerOrNull } from '@/lib/api-server';
import { renderMarkdown } from '@/lib/markdown';
import { formatSiteDateTime } from '@/lib/datetime';
import { buildPageMetadata } from '@/lib/seo';
import type { PostDetail, SiteSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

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
  return buildPageMetadata({
    title,
    description,
    canonical: `${site}/posts/${post.slug}`,
    siteTitle: settings.siteTitle,
    siteUrl: site,
    coverUrl: post.coverUrl,
    type: 'article',
  });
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
    <article className="grid gap-8 lg:grid-cols-[minmax(0,68ch)_220px] lg:justify-center">
      <div className="min-w-0 max-w-[68ch]">
        <ViewCounter slug={post.slug} />
        <h1 className="break-words text-3xl font-semibold">{post.title}</h1>
        <div className="mt-3 flex flex-wrap gap-3 text-sm text-muted-foreground">
          {post.publishedAt ? <time>{formatSiteDateTime(post.publishedAt)}</time> : null}
          <span>{post.viewCount} 阅读</span>
          {post.category ? <Link href={`/categories/${post.category.slug}`}>{post.category.name}</Link> : null}
        </div>
        {post.coverUrl ? (
          <SafeImage src={post.coverUrl} alt={post.title} className="mt-6 max-h-80 w-full rounded-xl object-cover" />
        ) : null}
        <div className="mt-6 lg:hidden">
          <TableOfContents items={toc} collapsible />
        </div>
        <div className="mt-8">
          <MarkdownBody html={html} />
        </div>
        <div className="mt-10 flex flex-col gap-2 text-sm">
          {post.prevPost ? <Link href={`/posts/${post.prevPost.slug}`}>上一篇：{post.prevPost.title}</Link> : null}
          {post.nextPost ? <Link href={`/posts/${post.nextPost.slug}`}>下一篇：{post.nextPost.title}</Link> : null}
        </div>
      </div>
      <aside className="hidden text-sm lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
        <TableOfContents items={toc} />
      </aside>
    </article>
  );
}
