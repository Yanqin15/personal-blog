'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Toaster } from 'sonner';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Settings,
  Tags,
} from 'lucide-react';
import { apiClient, ClientApiError } from '@/lib/api-client';
import { clearAllDrafts } from '@/lib/draft-storage';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/public/ThemeToggle';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { UnsavedChangesProvider, useUnsavedChanges } from '@/components/admin/UnsavedChangesContext';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

const links = [
  { href: '/admin', label: '概览', icon: LayoutDashboard, exact: true },
  { href: '/admin/posts', label: '文章', icon: FileText, exact: false },
  { href: '/admin/categories', label: '分类', icon: FolderOpen, exact: false },
  { href: '/admin/tags', label: '标签', icon: Tags, exact: false },
  { href: '/admin/settings', label: '设置', icon: Settings, exact: false },
];

const ROUTE_TITLES: Array<{ match: (p: string) => boolean; title: string }> = [
  { match: (p) => p === '/admin', title: '概览 · 博客后台' },
  { match: (p) => p === '/admin/posts', title: '文章管理 · 博客后台' },
  { match: (p) => p === '/admin/posts/new', title: '新建文章 · 博客后台' },
  { match: (p) => p.startsWith('/admin/posts/'), title: '编辑文章 · 博客后台' },
  { match: (p) => p.startsWith('/admin/categories'), title: '分类管理 · 博客后台' },
  { match: (p) => p.startsWith('/admin/tags'), title: '标签管理 · 博客后台' },
  { match: (p) => p.startsWith('/admin/settings'), title: '站点设置 · 博客后台' },
];

function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { dirty, confirmIfDirty } = useUnsavedChanges();
  const [name, setName] = useState('');
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const found = ROUTE_TITLES.find((r) => r.match(pathname));
    if (found) document.title = found.title;
  }, [pathname]);

  const loadMe = useCallback(() => {
    setAuthError('');
    apiClient<{ displayName: string }>('/auth/me')
      .then((me) => setName(me.displayName))
      .catch((err) => {
        if (err instanceof ClientApiError && err.statusCode === 401) {
          const target = pathname && pathname.startsWith('/admin') ? `?redirect=${encodeURIComponent(pathname)}` : '';
          router.replace(`/admin/login${target}`);
          return;
        }
        setAuthError(err instanceof ClientApiError ? err.message : '无法验证登录状态');
      });
  }, [pathname, router]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  async function doLogout() {
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } finally {
      clearAllDrafts();
      router.replace('/admin/login');
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/admin"
              className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground"
              onClick={(e) => {
                e.preventDefault();
                confirmIfDirty(() => router.push('/admin'));
              }}
            >
              <span>博客后台</span>
              {name ? <span className="text-sm font-normal text-muted-foreground">· {name}</span> : null}
            </Link>

            <div className="flex items-center gap-2 md:hidden">
              <Button variant="ghost" size="icon" asChild aria-label="查看前台站点" title="查看前台站点">
                <Link href="/" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                </Link>
              </Button>
              <ThemeToggle />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setLogoutOpen(true)}
                aria-label="登出"
                title="登出"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav aria-label="后台导航" className="flex flex-wrap items-center gap-1">
              {links.map((l) => {
                const Icon = l.icon;
                const active = l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm transition-colors',
                      active
                        ? 'bg-secondary font-medium text-secondary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                    onClick={(e) => {
                      e.preventDefault();
                      confirmIfDirty(() => router.push(l.href));
                    }}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="hidden items-center gap-2 md:flex">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  前台
                </Link>
              </Button>
              <ThemeToggle />
              <Button type="button" variant="outline" size="sm" onClick={() => setLogoutOpen(true)}>
                <LogOut className="h-4 w-4" />
                登出
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {authError ? (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{authError}</span>
              <Button type="button" variant="outline" size="sm" onClick={loadMe}>
                <RefreshCw className="h-3.5 w-3.5" />
                重试
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {children}
      </main>

      <ConfirmDialog
        open={logoutOpen}
        title="确认登出"
        description={
          dirty
            ? '当前页面有尚未保存的修改，且登出后将清除所有本地未保存草稿。确定立即登出吗？'
            : '登出后将清除本地未保存草稿。确定登出吗？'
        }
        confirmText="登出"
        variant="destructive"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          void doLogout();
        }}
      />
    </div>
  );
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster richColors position="top-right" theme={resolvedTheme === 'dark' ? 'dark' : 'light'} />;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <UnsavedChangesProvider>
      <AdminShell>{children}</AdminShell>
      <ThemedToaster />
    </UnsavedChangesProvider>
  );
}
