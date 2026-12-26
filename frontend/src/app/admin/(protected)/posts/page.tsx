'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { notifySaveResult } from '@/lib/cache-toast';
import { formatSiteDateTime } from '@/lib/datetime';
import { formatApiError, getPostStatusMeta } from '@/lib/error-message';
import type { CacheMeta, Paginated, PostListItem } from '@/lib/types';
import { Pagination } from '@/components/public/Pagination';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部' },
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿' },
  { value: 'archived', label: '已归档' },
];

function AdminPostsPageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const status = params.get('status') || '';
  const keyword = params.get('keyword') || '';
  const page = params.get('page') || '1';
  const pageSize = params.get('pageSize') || '10';
  const [keywordInput, setKeywordInput] = useState(keyword);
  const [data, setData] = useState<Paginated<PostListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PostListItem | null>(null);
  const [pendingArchive, setPendingArchive] = useState<PostListItem | null>(null);

  const queryString = useMemo(() => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (keyword) qs.set('keyword', keyword);
    qs.set('page', page);
    qs.set('pageSize', pageSize);
    return qs.toString();
  }, [status, keyword, page, pageSize]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        setData(await apiClient<Paginated<PostListItem>>(`/admin/posts?${queryString}`));
      } catch (e) {
        setError(formatApiError(e, '文章列表加载失败'));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [queryString],
  );

  useEffect(() => {
    setKeywordInput(keyword);
  }, [keyword]);

  useEffect(() => {
    void load(false);
  }, [load]);

  function updateQuery(next: Record<string, string>) {
    const qs = new URLSearchParams();
    const merged = { status, keyword, page, pageSize, ...next };
    if (merged.status) qs.set('status', merged.status);
    if (merged.keyword) qs.set('keyword', merged.keyword);
    qs.set('page', merged.page || '1');
    qs.set('pageSize', merged.pageSize || '10');
    router.push(`/admin/posts?${qs.toString()}`);
  }

  async function patch(id: number, body: Record<string, unknown>, successText = '已更新') {
    if (busyId !== null) return;
    setBusyId(id);
    setError('');
    try {
      const saved = await apiClient<CacheMeta>(`/admin/posts/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      notifySaveResult(saved, successText);
      await load(true);
    } catch (e) {
      const message = formatApiError(e, '操作失败');
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: number) {
    if (busyId !== null) return;
    setBusyId(id);
    setError('');
    try {
      const saved = await apiClient<CacheMeta>(`/admin/posts/${id}`, { method: 'DELETE' });
      notifySaveResult(saved, '文章已删除');
      await load(true);
    } catch (e) {
      const message = formatApiError(e, '删除失败');
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  const paginationBase = useMemo(() => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (keyword) qs.set('keyword', keyword);
    qs.set('pageSize', pageSize);
    const encoded = qs.toString();
    return encoded ? `/admin/posts?${encoded}` : '/admin/posts';
  }, [status, keyword, pageSize]);

  const hasFilters = Boolean(status || keyword);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">文章管理</h1>
            {data ? <Badge variant="secondary">{data.pagination.total} 篇</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">筛选、发布、置顶或编辑所有博客文章</p>
        </div>
        <Button asChild>
          <Link href="/admin/posts/new">
            <Plus className="h-4 w-4" />
            新建文章
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="状态筛选">
            {STATUS_FILTERS.map((item) => (
              <Button
                key={item.value || 'all'}
                type="button"
                size="sm"
                variant={status === item.value ? 'default' : 'outline'}
                onClick={() => updateQuery({ status: item.value, page: '1' })}
              >
                {item.label}
              </Button>
            ))}
          </div>

          <form
            className="flex w-full gap-2 lg:w-auto lg:min-w-[320px]"
            onSubmit={(e) => {
              e.preventDefault();
              updateQuery({ keyword: keywordInput.trim(), page: '1' });
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="按标题搜索"
                className="pl-8 pr-8"
                placeholder="按标题搜索…"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
              />
              {keywordInput ? (
                <button
                  type="button"
                  aria-label="清空搜索词"
                  className="absolute right-2 top-2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setKeywordInput('');
                    if (keyword) updateQuery({ keyword: '', page: '1' });
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <Button type="submit" variant="secondary">
              搜索
            </Button>
          </form>
        </CardContent>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void load(false)}>
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      ) : data && data.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <FileText className="h-9 w-9 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium">{hasFilters ? '没有符合筛选条件的文章' : '还没有任何文章'}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {hasFilters ? '可以尝试调整状态筛选或清空关键词' : '点击上方按钮撰写你的第一篇文章'}
            </p>
            <div className="mt-4 flex gap-2">
              {hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setKeywordInput('');
                    router.push('/admin/posts');
                  }}
                >
                  清空筛选
                </Button>
              ) : null}
              <Button size="sm" asChild>
                <Link href="/admin/posts/new">
                  <Plus className="h-4 w-4" />
                  新建文章
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : data ? (
        <>
          <Card className="hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[34%] px-3">标题</TableHead>
                  <TableHead className="px-3">分类</TableHead>
                  <TableHead className="px-3">状态</TableHead>
                  <TableHead className="px-3 text-right">阅读</TableHead>
                  <TableHead className="px-3">更新时间</TableHead>
                  <TableHead className="px-3 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((p) => {
                  const statusMeta = getPostStatusMeta(p.status);
                  const rowBusy = busyId === p.id;
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="px-3">
                        <div className="flex min-w-0 flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/admin/posts/${p.id}`}
                              className="max-w-[240px] truncate font-medium text-foreground hover:underline lg:max-w-[280px]"
                              title={p.title || '(无标题)'}
                            >
                              {p.title || '(无标题)'}
                            </Link>
                            {p.isPinned ? (
                              <Badge variant="secondary" className="shrink-0 gap-1">
                                <Pin className="h-3 w-3" />
                                置顶
                              </Badge>
                            ) : null}
                          </div>
                          <span className="max-w-[240px] truncate font-mono text-xs text-muted-foreground lg:max-w-[280px]">
                            /{p.slug}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-3 text-muted-foreground">
                        {p.category ? p.category.name : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-3">
                        <Badge variant="outline" className={statusMeta.badgeClass}>
                          {statusMeta.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-3 text-right tabular-nums text-muted-foreground">
                        {p.viewCount}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-3 text-xs text-muted-foreground">
                        {formatSiteDateTime(p.updatedAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button variant="ghost" size="sm" className="px-2" asChild>
                            <Link href={`/admin/posts/${p.id}`}>
                              <Pencil className="h-3.5 w-3.5" />
                              编辑
                            </Link>
                          </Button>
                          {p.status !== 'published' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="px-2"
                              disabled={busyId !== null}
                              onClick={() => void patch(p.id, { status: 'published' }, '文章已发布')}
                            >
                              {rowBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                              发布
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="px-2"
                              disabled={busyId !== null}
                              onClick={() => setPendingArchive(p)}
                            >
                              下线
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="px-2"
                            disabled={busyId !== null}
                            onClick={() =>
                              void patch(
                                p.id,
                                { isPinned: !p.isPinned },
                                p.isPinned ? '已取消置顶' : '已置顶',
                              )
                            }
                            title={p.isPinned ? '取消置顶' : '置顶'}
                          >
                            {p.isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                            {p.isPinned ? '取消置顶' : '置顶'}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busyId !== null}
                            className="px-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                            onClick={() => setPendingDelete(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            删除
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-3 md:hidden">
            {data.items.map((p) => {
              const statusMeta = getPostStatusMeta(p.status);
              return (
                <Card key={p.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={statusMeta.badgeClass}>
                          {statusMeta.label}
                        </Badge>
                        {p.isPinned ? (
                          <Badge variant="secondary" className="gap-1">
                            <Pin className="h-3 w-3" />
                            置顶
                          </Badge>
                        ) : null}
                        {p.category ? <Badge variant="outline">{p.category.name}</Badge> : null}
                      </div>
                      <Link href={`/admin/posts/${p.id}`} className="block font-medium text-foreground hover:underline">
                        {p.title || '(无标题)'}
                      </Link>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" />
                          {p.viewCount}
                        </span>
                        <span>更新于 {formatSiteDateTime(p.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/admin/posts/${p.id}`}>编辑</Link>
                      </Button>
                      {p.status !== 'published' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => void patch(p.id, { status: 'published' }, '文章已发布')}
                        >
                          发布
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => setPendingArchive(p)}
                        >
                          下线
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() =>
                          void patch(p.id, { isPinned: !p.isPinned }, p.isPinned ? '已取消置顶' : '已置顶')
                        }
                      >
                        {p.isPinned ? '取消置顶' : '置顶'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyId !== null}
                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/50"
                        onClick={() => setPendingDelete(p)}
                      >
                        删除
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Pagination pagination={data.pagination} basePath={paginationBase} />
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingArchive)}
        title="确认下线文章"
        description={
          pendingArchive
            ? `确定将文章《${pendingArchive.title || '无标题'}》下线并归档吗？下线后前台将不再公开展示。`
            : ''
        }
        confirmText="确认下线"
        onCancel={() => setPendingArchive(null)}
        onConfirm={() => {
          const id = pendingArchive?.id;
          setPendingArchive(null);
          if (id) void patch(id, { status: 'archived' }, '文章已下线归档');
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="确认删除文章"
        description={
          pendingDelete
            ? `确认物理删除文章《${pendingDelete.title || '无标题'}》？此操作不可恢复。`
            : ''
        }
        confirmText="永久删除"
        variant="destructive"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const id = pendingDelete?.id;
          setPendingDelete(null);
          if (id) void remove(id);
        }}
      />
    </div>
  );
}

export default function AdminPostsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <AdminPostsPageInner />
    </Suspense>
  );
}
