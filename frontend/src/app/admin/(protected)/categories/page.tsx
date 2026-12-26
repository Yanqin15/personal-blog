'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, FolderOpen, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminCategoriesPage() {
  const [items, setItems] = useState<Taxonomy[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Taxonomy | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [pageError, setPageError] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Taxonomy | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setPageError('');
    try {
      setItems(await apiClient<Taxonomy[]>('/admin/categories'));
    } catch (e) {
      setPageError(formatApiError(e, '分类列表加载失败'));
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
    setDescription('');
    setSortOrder(0);
    setDialogError('');
    setOpen(true);
  }

  function startEdit(item: Taxonomy) {
    setEditing(item);
    setName(item.name);
    setSlug(item.slug);
    setDescription(item.description || '');
    setSortOrder(item.sortOrder ?? 0);
    setDialogError('');
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      setDialogError('请输入分类名称');
      return;
    }

    setSubmitting(true);
    setDialogError('');
    try {
      const body = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        description: description.trim(),
        sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
      };
      const saved = editing
        ? await apiClient<CacheMeta>(`/admin/categories/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) })
        : await apiClient<CacheMeta>('/admin/categories', { method: 'POST', body: JSON.stringify(body) });
      notifySaveResult(saved, editing ? '分类已更新' : '分类已创建');
      setOpen(false);
      await load(true);
    } catch (err) {
      setDialogError(formatApiError(err, '保存分类失败'));
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(item: Taxonomy) {
    if (deletingId !== null) return;
    setDeletingId(item.id);
    setPageError('');
    try {
      const saved = await apiClient<CacheMeta>(`/admin/categories/${item.id}`, { method: 'DELETE' });
      notifySaveResult(saved, '分类已删除');
      await load(true);
    } catch (err) {
      const msg = formatApiError(err, '删除分类失败');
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
            <h1 className="text-2xl font-semibold tracking-tight">分类管理</h1>
            {!loading ? <Badge variant="secondary">{items.length} 个</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">管理文章分类及前台展示顺序（排序值越小越靠前）</p>
        </div>
        <Button type="button" onClick={startCreate}>
          <Plus className="h-4 w-4" />
          新建分类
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
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <FolderOpen className="h-9 w-9 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium">还没有任何分类</p>
            <p className="mt-1 text-xs text-muted-foreground">创建分类可以帮助读者更清晰地按主题浏览文章</p>
            <Button size="sm" className="mt-4" onClick={startCreate}>
              <Plus className="h-4 w-4" />
              新建分类
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const totalPosts = item.totalPostCount ?? 0;
            const cannotDelete = totalPosts > 0;
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{item.name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        /{item.slug}
                      </Badge>
                      <Badge variant="secondary">排序 {item.sortOrder ?? 0}</Badge>
                    </div>
                    {item.description ? (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    ) : null}
                    <div className="text-xs text-muted-foreground">
                      公开文章 {item.publishedPostCount} 篇 · 全部文章 {totalPosts} 篇
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => startEdit(item)}>
                      <Pencil className="h-3.5 w-3.5" />
                      编辑
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={cannotDelete || deletingId !== null}
                      title={cannotDelete ? `该分类下仍有 ${totalPosts} 篇文章，无法删除` : '删除分类'}
                      className={
                        cannotDelete
                          ? undefined
                          : 'border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/50'
                      }
                      onClick={() => setPendingDelete(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      删除
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <FormDialog
        open={open}
        title={editing ? '编辑分类' : '新建分类'}
        description="纯中文分类名请手动填写英文/数字连字符格式的 Slug。"
        error={dialogError}
        submitting={submitting}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setDialogError('');
        }}
        onSubmit={onSubmit}
      >
        <div className="space-y-2">
          <Label htmlFor="cat-name">分类名称</Label>
          <Input
            id="cat-name"
            placeholder="例如：后端架构"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (dialogError) setDialogError('');
            }}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cat-slug">Slug（中文名必填）</Label>
          <Input
            id="cat-slug"
            className="font-mono"
            placeholder="例如：backend-arch（英文名可留空自动生成）"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              if (dialogError) setDialogError('');
            }}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cat-desc">描述（可选）</Label>
          <Textarea
            id="cat-desc"
            rows={2}
            placeholder="分类简介，将展示在分类归档页"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cat-sort">排序值（数字越小越靠前）</Label>
          <Input
            id="cat-sort"
            type="number"
            placeholder="0"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="确认删除分类"
        description={pendingDelete ? `确认删除分类「${pendingDelete.name}」吗？此操作不可撤销。` : ''}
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
