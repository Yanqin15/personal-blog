import type { Metadata } from 'next';
import { MarkdownBody } from '@/components/public/MarkdownBody';
import { apiServer } from '@/lib/api-server';
import { renderMarkdown } from '@/lib/markdown';
import { buildAlternates } from '@/lib/seo';
import type { SiteSettings } from '@/lib/types';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const site = settings.siteUrl.replace(/\/$/, '');
  return {
    title: `关于 · ${settings.siteTitle}`,
    description: settings.defaultSeoDescription || '关于本站',
    alternates: buildAlternates(`${site}/about`, settings.siteTitle),
  };
}

export default async function AboutPage() {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  const { html } = await renderMarkdown(settings.aboutContentMd || '尚未填写关于页内容。');
  return (
    <div>
      <h1 className="text-2xl font-semibold">关于</h1>
      <div className="mt-6">
        <MarkdownBody html={html} />
      </div>
    </div>
  );
}
