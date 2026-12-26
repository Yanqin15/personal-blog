import { apiServer } from '@/lib/api-server';
import type { SiteSettings } from '@/lib/types';

export function normalizeSiteUrl(url: string): string {
  return url.replace(/\/$/, '');
}

export function fallbackSiteUrl(): string {
  return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000');
}

export async function resolveSiteUrl(): Promise<string> {
  try {
    const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
    if (settings.siteUrl) return normalizeSiteUrl(settings.siteUrl);
  } catch {
    // fall through to env
  }
  return fallbackSiteUrl();
}

export function toAbsoluteUrl(pathOrUrl: string | null | undefined, siteUrl: string): string | null {
  if (!pathOrUrl) return null;
  const value = pathOrUrl.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  const base = normalizeSiteUrl(siteUrl);
  return value.startsWith('/') ? `${base}${value}` : `${base}/${value}`;
}
