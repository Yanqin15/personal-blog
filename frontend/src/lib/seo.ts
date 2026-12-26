import type { Metadata } from 'next';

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
