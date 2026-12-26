import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';
import type { SiteSettings } from '@/lib/types';

export function SiteHeader({ settings }: { settings: SiteSettings }) {
  return (
    <header className="border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-ink-900/90">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="min-w-0">
          <div className="truncate text-lg font-semibold">{settings.siteTitle}</div>
          {settings.siteSubtitle ? (
            <div className="truncate text-xs text-slate-500">{settings.siteSubtitle}</div>
          ) : null}
        </Link>
        <nav className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/">首页</Link>
          <Link href="/archives">归档</Link>
          <Link href="/search">搜索</Link>
          <Link href="/about">关于</Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
