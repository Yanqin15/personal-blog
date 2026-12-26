import type { MetadataRoute } from 'next';
import { apiServer } from '@/lib/api-server';
import { fallbackSiteUrl } from '@/lib/site-url';
import type { SiteSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let settings: SiteSettings | null = null;
  let data = { posts: [] as { slug: string; updatedAt: string }[], categories: [] as { slug: string; updatedAt: string }[], tags: [] as { slug: string; updatedAt: string }[] };
  try {
    settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
    data = await apiServer('/sitemap-data', { tags: ['posts', 'taxonomies', 'sitemap'], revalidate: 60 });
  } catch {
    settings = null;
  }
  const base = (settings?.siteUrl || fallbackSiteUrl()).replace(/\/$/, '');
  return [
    { url: `${base}/`, lastModified: new Date() },
    { url: `${base}/about`, lastModified: new Date() },
    { url: `${base}/search`, lastModified: new Date() },
    { url: `${base}/archives`, lastModified: new Date() },
    ...data.posts.map((p) => ({ url: `${base}/posts/${p.slug}`, lastModified: p.updatedAt })),
    ...data.categories.map((c) => ({ url: `${base}/categories/${c.slug}`, lastModified: c.updatedAt })),
    ...data.tags.map((t) => ({ url: `${base}/tags/${t.slug}`, lastModified: t.updatedAt })),
  ];
}
