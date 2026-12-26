'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileEdit,
  FileText,
  PenSquare,
  Pin,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { formatSiteDateTime } from '@/lib/datetime';
import { formatApiError, getPostStatusMeta } from '@/lib/error-message';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

type Overview = {
  publishedCount: number;
  draftCount: number;
  archivedCount: number;
  totalViews: number;
  recentPosts: {
    id: number;
    title: string;
    slug?: string;
    status: string;
    isPinned?: boolean;
    viewCount?: number;
    updatedAt: string;
  }[];
};

export default function AdminHomePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    apiClient<Overview>('/admin/overview')
      .then(setData)
      .catch((err) => {
        setData(null);
        setError(formatApiError(err, '概览加载失败'));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-20" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-28" />
          </CardHeader>
          <CardContent className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">概览</h1>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{error || '概览加载失败'}</span>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const cards = [
    {
      label: '已发布',
      value: data.publishedCount,
      href: '/admin/posts?status=published',
      icon: CheckCircle2,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: '草稿箱',
      value: data.draftCount,
      href: '/admin/posts?status=draft',
      icon: FileEdit,
      iconClass: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: '已归档',
      value: data.archivedCount,
      href: '/admin/posts?status=archived',
      icon: Archive,
      iconClass: 'text-slate-500 dark:text-slate-400',
    },
    {
      label: '总阅读量',
      value: data.totalViews,
      href: '/admin/posts',
      icon: Eye,
      iconClass: 'text-sky-600 dark:text-sky-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">概览</h1>
          <p className="mt-1 text-sm text-muted-foreground">查看站点内容统计与近期编辑动态</p>
        </div>
        <Button asChild>
          <Link href="/admin/posts/new">
            <PenSquare className="h-4 w-4" />
            写新文章
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group block">
              <Card className="transition-colors group-hover:border-primary/40">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardDescription className="text-sm font-medium">{card.label}</CardDescription>
                  <Icon className={`h-4 w-4 ${card.iconClass}`} />
                </CardHeader>
                <CardContent className="flex items-baseline justify-between">
                  <div className="text-2xl font-bold tracking-tight">{card.value.toLocaleString()}</div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">最近更新</CardTitle>
            <CardDescription className="mt-1">按最后更新时间排序的近期文章</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/admin/posts">
              全部文章
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {data.recentPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-10 text-center">
              <FileText className="h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">还没有任何文章</p>
              <p className="mt-1 text-xs text-muted-foreground">开始撰写你的第一篇博客内容吧</p>
              <Button size="sm" className="mt-4" asChild>
                <Link href="/admin/posts/new">
                  <PenSquare className="h-4 w-4" />
                  创建第一篇文章
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.recentPosts.map((p) => {
                const statusMeta = getPostStatusMeta(p.status);
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/posts/${p.id}`}
                          className="truncate font-medium text-foreground hover:underline"
                        >
                          {p.title || '(无标题)'}
                        </Link>
                        <Badge variant="outline" className={statusMeta.badgeClass}>
                          {statusMeta.label}
                        </Badge>
                        {p.isPinned ? (
                          <Badge variant="secondary" className="gap-1">
                            <Pin className="h-3 w-3" />
                            置顶
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>更新于 {formatSiteDateTime(p.updatedAt)}</span>
                        {typeof p.viewCount === 'number' ? <span>阅读 {p.viewCount}</span> : null}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/admin/posts/${p.id}`}>编辑</Link>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
