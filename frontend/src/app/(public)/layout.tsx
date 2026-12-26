import { SiteFooter } from '@/components/public/SiteFooter';
import { SiteHeader } from '@/components/public/SiteHeader';
import { apiServer } from '@/lib/api-server';
import type { SiteSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const settings = await apiServer<SiteSettings>('/settings/public', { tags: ['settings'], revalidate: 60 });
  return (
    <>
      <SiteHeader settings={settings} />
      <main className="mx-auto min-h-[70vh] max-w-5xl px-4 py-8">{children}</main>
      <SiteFooter settings={settings} />
    </>
  );
}
