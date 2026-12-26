import { Feed } from 'feed';
import { apiServer } from '@/lib/api-server';
import type { Paginated, PostListItem, SiteSettings } from '@/lib/types';

export const revalidate = 60;
export const dynamic = 'force-dynamic';

function stripIllegalXmlChars(input: string) {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

export async function GET() {
  let settings: SiteSettings = {
    siteTitle: '个人技术博客',
    siteSubtitle: null,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
    defaultSeoDescription: null,
    aboutContentMd: null,
    footerText: null,
    socialLinks: [],
  };
  let posts: Paginated<PostListItem> = { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
  try {
    settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
    posts = await apiServer<Paginated<PostListItem>>('/posts?sort=latest&pageSize=20', {
      tags: ['posts', 'settings'],
      revalidate: 60,
    });
  } catch {
    // Docker image build may run without a reachable backend.
  }
  const site = (settings.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  // Prefer public settings.siteUrl so RSS stays aligned with sitemap and robots.
  const feed = new Feed({
    title: stripIllegalXmlChars(settings.siteTitle),
    description: stripIllegalXmlChars(settings.defaultSeoDescription || settings.siteSubtitle || settings.siteTitle),
    id: site,
    link: site,
    language: 'zh-CN',
    updated: posts.items[0]?.publishedAt ? new Date(posts.items[0].publishedAt) : new Date(),
    feedLinks: { rss: `${site}/rss.xml` },
    copyright: `© ${new Date().getFullYear()} ${settings.siteTitle}`,
  });

  for (const post of posts.items.slice(0, 20)) {
    const url = `${site}/posts/${post.slug}`;
    feed.addItem({
      title: stripIllegalXmlChars(post.title),
      id: url,
      link: url,
      description: stripIllegalXmlChars(post.summary || ''),
      date: post.publishedAt ? new Date(post.publishedAt) : new Date(post.updatedAt),
    });
  }

  return new Response(feed.rss2(), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
}
