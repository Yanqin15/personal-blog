import type { SiteSettings } from '@/lib/types';

export function SiteFooter({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="mt-16 border-t border-slate-200 py-8 text-sm text-slate-500 dark:border-slate-800">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4">
        <div className="flex flex-wrap gap-3">
          {(settings.socialLinks || []).map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
              {link.name}
            </a>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span>{settings.footerText || `© ${new Date().getFullYear()} ${settings.siteTitle}`}</span>
          <a href="/rss.xml">RSS</a>
        </div>
      </div>
    </footer>
  );
}
