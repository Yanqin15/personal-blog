import type { MetadataRoute } from 'next';
import { apiServer } from '@/lib/api-server';
import type { SiteSettings } from '@/lib/types';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const data = await apiServer<{
    posts: { slug: string; updatedAt: string }[];
    categories: { slug: string; updatedAt: string }[];
    tags: { slug: string; updatedAt: string }[];
  }>('/sitemap-data', { tags: ['posts', 'taxonomies', 'sitemap'], revalidate: 60 });
  const base = (settings.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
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
