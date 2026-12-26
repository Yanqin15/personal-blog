'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, Pencil, Plus, RefreshCw, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { notifySaveResult } from '@/lib/cache-toast';
import { formatApiError } from '@/lib/error-message';
import type { CacheMeta, Taxonomy } from '@/lib/types';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { FormDialog } from '@/components/admin/form-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminTagsPage() {
  const [items, setItems] = useState<Taxonomy[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Taxonomy | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [pageError, setPageError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Taxonomy | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setPageError('');
    try {
      setItems(await apiClient<Taxonomy[]>('/admin/tags'));
    } catch (e) {
      setPageError(formatApiError(e, '标签列表加载失败'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  function startCreate() {
    setEditing(null);
    setName('');
    setSlug('');
    setDialogError('');
    setOpen(true);
  }

  function startEdit(item: Taxonomy) {
    setEditing(item);
    setName(item.name);
    setSlug(item.slug);
    setDialogError('');
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      setDialogError('请输入标签名称');
      return;
    }

    setSubmitting(true);
    setDialogError('');
    try {
      const body = { name: name.trim(), slug: slug.trim() || undefined };
      const saved = editing
        ? await apiClient<CacheMeta>(`/admin/tags/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) })
        : await apiClient<CacheMeta>('/admin/tags', { method: 'POST', body: JSON.stringify(body) });
      notifySaveResult(saved, editing ? '标签已更新' : '标签已创建');
      setOpen(false);
      await load(true);
    } catch (err) {
      setDialogError(formatApiError(err, '保存标签失败'));
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(item: Taxonomy) {
    if (deletingId !== null) return;
    setDeletingId(item.id);
    setPageError('');
    try {
      const saved = await apiClient<CacheMeta>(`/admin/tags/${item.id}`, { method: 'DELETE' });
      notifySaveResult(saved, '标签已删除');
      await load(true);
    } catch (err) {
      const msg = formatApiError(err, '删除标签失败');
      setPageError(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">标签管理</h1>
            {!loading ? <Badge variant="secondary">{items.length} 个</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">管理文章标签，删除标签不会影响已关联的文章</p>
        </div>
        <Button type="button" onClick={startCreate}>
          <Plus className="h-4 w-4" />
          新建标签
        </Button>
      </div>

      {pageError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{pageError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void load(false)}>
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Tags className="h-9 w-9 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium">还没有任何标签</p>
            <p className="mt-1 text-xs text-muted-foreground">为文章打上标签，方便读者按技术栈或关键词检索</p>
            <Button size="sm" className="mt-4" onClick={startCreate}>
              <Plus className="h-4 w-4" />
              新建标签
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">#{item.name}</span>
                    <Badge variant="outline" className="font-mono text-xs">
                      /{item.slug}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    公开 {item.publishedPostCount} 篇 · 全部 {item.totalPostCount ?? 0} 篇
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => startEdit(item)}>
                    <Pencil className="h-3.5 w-3.5" />
                    编辑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deletingId !== null}
                    className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/50"
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <FormDialog
        open={open}
        title={editing ? '编辑标签' : '新建标签'}
        description="纯中文标签名请手动填写英文/数字连字符格式的 Slug。"
        error={dialogError}
        submitting={submitting}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setDialogError('');
        }}
        onSubmit={onSubmit}
      >
        <div className="space-y-2">
          <Label htmlFor="tag-name">标签名称</Label>
          <Input
            id="tag-name"
            placeholder="例如：TypeScript"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (dialogError) setDialogError('');
            }}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="tag-slug">Slug（中文名必填）</Label>
          <Input
            id="tag-slug"
            className="font-mono"
            placeholder="例如：typescript（英文名可留空自动生成）"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              if (dialogError) setDialogError('');
            }}
          />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="确认删除标签"
        description={pendingDelete ? `确认删除标签「#${pendingDelete.name}」吗？关联文章会保留，仅解除标签关联。` : ''}
        confirmText="确认删除"
        variant="destructive"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const item = pendingDelete;
          setPendingDelete(null);
          if (item) void remove(item);
        }}
      />
    </div>
  );
}
