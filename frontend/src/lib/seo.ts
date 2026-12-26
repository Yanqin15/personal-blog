import type { Metadata } from 'next';
import { normalizeSiteUrl, toAbsoluteUrl } from '@/lib/site-url';

export function buildAlternates(canonical: string, siteTitle: string): NonNullable<Metadata['alternates']> {
  return {
    canonical,
    types: {
      'application/rss+xml': [
        {
          url: '/rss.xml',
          title: `${siteTitle} RSS`,
        },
      ],
    },
  };
}

export function buildPageMetadata(input: {
  title: string;
  description: string;
  canonical: string;
  siteTitle: string;
  siteUrl: string;
  coverUrl?: string | null;
  defaultImage?: string | null;
  type?: 'website' | 'article';
}): Metadata {
  const siteUrl = normalizeSiteUrl(input.siteUrl);
  const image = toAbsoluteUrl(input.coverUrl, siteUrl) || toAbsoluteUrl(input.defaultImage, siteUrl);
  const metadata: Metadata = {
    title: input.title,
    description: input.description,
    alternates: buildAlternates(input.canonical, input.siteTitle),
    openGraph: {
      title: input.title,
      description: input.description,
      url: input.canonical,
      siteName: input.siteTitle,
      type: input.type || 'website',
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: input.title,
      description: input.description,
      ...(image ? { images: [image] } : {}),
    },
  };
  return metadata;
}
