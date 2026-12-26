'use client';

import { ClipboardEvent, DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bold,
  Code,
  Copy,
  ExternalLink,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  Loader2,
  MoreHorizontal,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';
import { apiClient, ClientApiError } from '@/lib/api-client';
import { notifySaveResult } from '@/lib/cache-toast';
import { formatSiteDateTime } from '@/lib/datetime';
import {
  draftKey,
  draftsEqual,
  readDraft,
  removeDraft,
  writeDraft,
} from '@/lib/draft-storage';
import { formatApiError, getPostStatusMeta } from '@/lib/error-message';
import { renderMarkdown } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import type { AdminPost, CacheMeta, Taxonomy, UploadResult } from '@/lib/types';
import { MarkdownBody } from '@/components/public/MarkdownBody';
import { SafeImage } from '@/components/public/SafeImage';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { useUnsavedChanges } from '@/components/admin/UnsavedChangesContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type EditorData = {
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  coverUrl: string;
  status: 'draft' | 'published' | 'archived';
  isPinned: boolean;
  categoryId: number | '';
  tagIds: number[];
  seoTitle: string;
  seoDescription: string;
};

const emptyData: EditorData = {
  title: '',
  slug: '',
  summary: '',
  contentMd: '',
  coverUrl: '',
  status: 'draft',
  isPinned: false,
  categoryId: '',
  tagIds: [],
  seoTitle: '',
  seoDescription: '',
};

function asciiSlugFromTitle(title: string) {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeFallbackSlug() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `post-${y}${m}${d}-${Math.random().toString(36).slice(2, 6)}`;
}

function fromAdminPost(p: AdminPost): EditorData {
  return {
    title: p.title,
    slug: p.slug,
    summary: p.summary,
    contentMd: p.contentMd,
    coverUrl: p.coverUrl || '',
    status: p.status,
    isPinned: p.isPinned,
    categoryId: p.categoryId ?? '',
    tagIds: p.tagIds,
    seoTitle: p.seoTitle || '',
    seoDescription: p.seoDescription || '',
  };
}

export function PostEditor({ postId }: { postId?: number }) {
  const router = useRouter();
  const { setDirty, confirmIfDirty } = useUnsavedChanges();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackSlugRef = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<EditorData>(emptyData);
  const [slugTouched, setSlugTouched] = useState(Boolean(postId));
  const [version, setVersion] = useState(1);
  const [categories, setCategories] = useState<Taxonomy[]>([]);
  const [tags, setTags] = useState<Taxonomy[]>([]);
  const [newTag, setNewTag] = useState('');
  const [newTagSlug, setNewTagSlug] = useState('');
  const [addingTag, setAddingTag] = useState(false);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [baseline, setBaseline] = useState<EditorData>(emptyData);
  const [restoreDraft, setRestoreDraft] = useState<{ data: EditorData; savedAt: number } | null>(null);
  const [draftVersionChanged, setDraftVersionChanged] = useState(false);
  const [lastLocalSaveAt, setLastLocalSaveAt] = useState<number | null>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const key = draftKey(postId);

  const isDirty = loaded && !loadError && !draftsEqual(data, baseline);

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [moreMenuOpen]);

  const loadAll = useCallback(async () => {
    setLoadError('');
    setLoaded(false);
    setConflict(false);
    try {
      const [cats, tagList] = await Promise.all([
        apiClient<Taxonomy[]>('/admin/categories'),
        apiClient<Taxonomy[]>('/admin/tags'),
      ]);
      setCategories(cats);
      setTags(tagList);
    } catch (err) {
      setLoadError(formatApiError(err, '分类或标签加载失败'));
      return;
    }

    if (!postId) {
      const stored = readDraft<EditorData>(key);
      if (stored && !draftsEqual(stored.data, emptyData)) {
        setRestoreDraft({ data: stored.data, savedAt: stored.savedAt });
      }
      setLoaded(true);
      return;
    }

    try {
      const p = await apiClient<AdminPost>(`/admin/posts/${postId}`);
      const next = fromAdminPost(p);
      setData(next);
      setBaseline(next);
      setSlugTouched(true);
      setVersion(p.version);
      const stored = readDraft<EditorData>(key);
      if (stored && !draftsEqual(stored.data, next)) {
        setRestoreDraft({ data: stored.data, savedAt: stored.savedAt });
        setDraftVersionChanged(stored.baseVersion !== p.version);
      }
      setLoaded(true);
    } catch (err) {
      setLoadError(formatApiError(err, '文章加载失败'));
    }
  }, [postId, key]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (slugTouched) return;
    const trimmed = data.title.trim();
    if (!trimmed) {
      setData((prev) => (prev.slug ? { ...prev, slug: '' } : prev));
      return;
    }
    const ascii = asciiSlugFromTitle(trimmed);
    const nextSlug = ascii || (fallbackSlugRef.current ??= makeFallbackSlug());
    setData((prev) => (prev.slug === nextSlug ? prev : { ...prev, slug: nextSlug }));
  }, [data.title, slugTouched]);

  const renderSeqRef = useRef(0);
  const renderPreview = useDebouncedCallback((md: string) => {
    const seq = ++renderSeqRef.current;
    renderMarkdown(md).then((r) => {
      if (seq === renderSeqRef.current) setPreview(r.html);
    });
  }, 200);

  useEffect(() => {
    renderPreview(data.contentMd);
  }, [data.contentMd, renderPreview]);

  const persistDraft = useDebouncedCallback((next: EditorData, baseVersion: number) => {
    if (!loaded || restoreDraft) return;
    if (draftsEqual(next, baseline)) {
      removeDraft(key);
      setLastLocalSaveAt(null);
      return;
    }
    const savedAt = Date.now();
    writeDraft(key, { savedAt, baseVersion, data: next });
    setLastLocalSaveAt(savedAt);
  }, 2000);

  useEffect(() => {
    if (!loaded || restoreDraft || !isDirty) return;
    persistDraft(data, version);
  }, [data, loaded, restoreDraft, isDirty, persistDraft, version]);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  function patch(partial: Partial<EditorData>) {
    setData((prev) => ({ ...prev, ...partial }));
  }

  function replacePlaceholder(placeholder: string, replacement: string) {
    setData((prev) => ({
      ...prev,
      contentMd: prev.contentMd.includes(placeholder)
        ? prev.contentMd.replace(placeholder, replacement)
        : prev.contentMd,
    }));
  }

  function insertMarkdown(before: string, after = '', placeholder = '') {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? data.contentMd.length;
    const end = el?.selectionEnd ?? data.contentMd.length;
    const selected = data.contentMd.slice(start, end) || placeholder;
    const nextContent =
      data.contentMd.slice(0, start) + before + selected + after + data.contentMd.slice(end);
    patch({ contentMd: nextContent });
    requestAnimationFrame(() => {
      if (!el) return;
      const selStart = start + before.length;
      const selEnd = selStart + selected.length;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  }

  async function uploadImage(file: File) {
    const cursor = textareaRef.current?.selectionStart ?? data.contentMd.length;
    const token = `uploading-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const placeholder = `![${token}]()`;
    setData((prev) => ({
      ...prev,
      contentMd: prev.contentMd.slice(0, cursor) + placeholder + prev.contentMd.slice(cursor),
    }));
    setUploadingCount((n) => n + 1);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await apiClient<UploadResult>('/admin/uploads/image', { method: 'POST', body: fd });
      const insert = `![image](${uploaded.url})`;
      replacePlaceholder(placeholder, insert);
      toast.success('图片已插入正文');
    } catch (err) {
      replacePlaceholder(placeholder, '');
      toast.error(formatApiError(err, '图片上传失败'));
    } finally {
      setUploadingCount((n) => Math.max(0, n - 1));
    }
  }

  async function uploadCover(file: File) {
    setUploadingCount((n) => n + 1);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await apiClient<UploadResult>('/admin/uploads/image', { method: 'POST', body: fd });
      patch({ coverUrl: uploaded.url });
      toast.success('封面上传成功');
    } catch (err) {
      toast.error(formatApiError(err, '封面上传失败'));
    } finally {
      setUploadingCount((n) => Math.max(0, n - 1));
    }
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    void uploadImage(file);
  }

  function onDrop(e: DragEvent<HTMLTextAreaElement>) {
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    void uploadImage(file);
  }

  const submitWithStatus = useCallback(
    async (overrideStatus?: EditorData['status']) => {
      if (pending || uploadingCount > 0) return;
      if (loadError || !loaded) {
        setError(loadError || '内容尚未加载完成，无法保存');
        return;
      }

      const targetStatus = overrideStatus ?? data.status;
      if (targetStatus === 'published') {
        if (!data.title.trim()) {
          setError('发布文章前请先填写标题');
          return;
        }
        if (!data.contentMd.trim()) {
          setError('发布文章前请先填写正文内容');
          return;
        }
      }

      const body = {
        title: data.title,
        slug: data.slug,
        summary: data.summary,
        contentMd: data.contentMd,
        coverUrl: data.coverUrl || null,
        status: targetStatus,
        isPinned: data.isPinned,
        categoryId: data.categoryId === '' ? null : Number(data.categoryId),
        tagIds: data.tagIds,
        seoTitle: data.seoTitle || null,
        seoDescription: data.seoDescription || null,
      };

      setPending(true);
      setError('');
      setConflict(false);
      try {
        if (postId) {
          const saved = await apiClient<AdminPost & CacheMeta>(`/admin/posts/${postId}`, {
            method: 'PUT',
            body: JSON.stringify({ ...body, version }),
          });
          const next = fromAdminPost(saved);
          setData(next);
          setBaseline(next);
          setVersion(saved.version);
          persistDraft.cancel();
          removeDraft(key);
          setLastLocalSaveAt(null);
          notifySaveResult(
            saved,
            targetStatus === 'published'
              ? '文章已更新并发布'
              : targetStatus === 'archived'
                ? '文章已归档下线'
                : '草稿已保存',
          );
        } else {
          const created = await apiClient<AdminPost & CacheMeta>('/admin/posts', {
            method: 'POST',
            body: JSON.stringify(body),
          });
          persistDraft.cancel();
          removeDraft(key);
          setLastLocalSaveAt(null);
          notifySaveResult(created, targetStatus === 'published' ? '文章已发布' : '草稿已创建');
          router.replace(`/admin/posts/${created.id}`);
        }
      } catch (err) {
        if (err instanceof ClientApiError && err.code === 'VERSION_CONFLICT') {
          setConflict(true);
          setError('保存冲突：服务器上的文章已被其他会话更新。你的当前输入已保留，可先复制内容再重新加载最新版本。');
        } else {
          setError(formatApiError(err, '保存失败'));
        }
      } finally {
        setPending(false);
      }
    },
    [data, key, loadError, loaded, pending, persistDraft, postId, router, uploadingCount, version],
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void submitWithStatus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitWithStatus]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await submitWithStatus('published');
  }

  async function addTag() {
    if (!newTag.trim() || addingTag) return;
    setAddingTag(true);
    try {
      const created = await apiClient<Taxonomy & CacheMeta>('/admin/tags', {
        method: 'POST',
        body: JSON.stringify({ name: newTag.trim(), slug: newTagSlug.trim() || undefined }),
      });
      notifySaveResult(created, '标签已新增');
      setTags((prev) => [...prev, created]);
      setData((prev) => ({
        ...prev,
        tagIds: prev.tagIds.includes(created.id) ? prev.tagIds : [...prev.tagIds, created.id],
      }));
      setNewTag('');
      setNewTagSlug('');
    } catch (err) {
      toast.error(formatApiError(err, '新增标签失败'));
    } finally {
      setAddingTag(false);
    }
  }

  async function copyCurrentMarkdown() {
    try {
      await navigator.clipboard.writeText(data.contentMd);
      toast.success('已复制当前 Markdown 正文到剪贴板');
    } catch {
      toast.error('复制失败，请手动全选复制');
    }
  }

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>加载失败，已阻止保存</AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="h-3.5 w-3.5" />
            重新加载
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!loaded) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-48 w-full" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[420px] w-full" />
          <Skeleton className="h-[420px] w-full" />
        </div>
      </div>
    );
  }

  const statusMeta = getPostStatusMeta(data.status);
  const wordCount = data.contentMd.trim() ? data.contentMd.trim().length : 0;

  const toolbarButtons = [
    { label: '二级标题', icon: Heading2, action: () => insertMarkdown('\n## ', '\n', '小节标题') },
    { label: '三级标题', icon: Heading3, action: () => insertMarkdown('\n### ', '\n', '子标题') },
    { label: '粗体', icon: Bold, action: () => insertMarkdown('**', '**', '加粗文本') },
    { label: '斜体', icon: Italic, action: () => insertMarkdown('*', '*', '斜体文本') },
    { label: '代码块', icon: Code, action: () => insertMarkdown('\n```ts\n', '\n```\n', '// 代码') },
    { label: '引用', icon: Quote, action: () => insertMarkdown('\n> ', '\n', '引用内容') },
    { label: '链接', icon: Link2, action: () => insertMarkdown('[', '](https://)', '链接文字') },
  ];

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Card className="sticky top-[68px] z-30 border-border/90 bg-card/95 backdrop-blur">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={() => confirmIfDirty(() => router.push('/admin/posts'))}
            >
              <ArrowLeft className="h-4 w-4" />
              返回列表
            </Button>
            <Badge variant="outline" className={statusMeta.badgeClass}>
              {statusMeta.label}
            </Badge>
            {isDirty ? (
              <span className="text-amber-600 dark:text-amber-400">有未保存修改</span>
            ) : (
              <span className="text-muted-foreground">已与服务器同步</span>
            )}
            {lastLocalSaveAt ? (
              <span className="text-muted-foreground">· 本地草稿已存 ({formatSiteDateTime(new Date(lastLocalSaveAt))})</span>
            ) : null}
            {uploadingCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                图片上传中…
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {postId && baseline.status === 'published' && baseline.slug ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/posts/${baseline.slug}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  查看前台
                </Link>
              </Button>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending || uploadingCount > 0}
              onClick={() => void submitWithStatus('draft')}
            >
              <Save className="h-4 w-4" />
              保存草稿
            </Button>

            <Button type="submit" size="sm" disabled={pending || uploadingCount > 0}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {pending ? '保存中…' : data.status === 'published' ? '更新文章' : '发布文章'}
            </Button>

            {postId ? (
              <div className="relative" ref={menuRef}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="更多状态操作"
                  aria-expanded={moreMenuOpen}
                  onClick={() => setMoreMenuOpen((prev) => !prev)}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
                {moreMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-10 z-50 w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
                  >
                    {data.status !== 'archived' ? (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setArchiveConfirmOpen(true);
                        }}
                      >
                        <Archive className="h-4 w-4" />
                        归档 / 下线
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          void submitWithStatus('draft');
                        }}
                      >
                        <RotateCcw className="h-4 w-4" />
                        恢复为草稿
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {restoreDraft ? (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>检测到未保存的本地草稿</AlertTitle>
          <AlertDescription className="mt-1 space-y-2">
            <p>
              保存时间：{formatSiteDateTime(new Date(restoreDraft.savedAt))}。
              {draftVersionChanged ? ' 注意：服务器文章版本已变更，恢复草稿可能覆盖较新内容。' : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setData(restoreDraft.data);
                  setSlugTouched(true);
                  setRestoreDraft(null);
                  setDraftVersionChanged(false);
                }}
              >
                恢复草稿
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  removeDraft(key);
                  setRestoreDraft(null);
                  setDraftVersionChanged(false);
                }}
              >
                丢弃草稿
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant={conflict ? 'warning' : 'destructive'}>
          {conflict ? <AlertTriangle className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            {conflict && postId ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void copyCurrentMarkdown()}>
                  <Copy className="h-3.5 w-3.5" />
                  复制当前正文
                </Button>
                <Button type="button" size="sm" onClick={() => void loadAll()}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新加载最新版
                </Button>
              </div>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">基础信息</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="post-title">文章标题</Label>
              <Input
                id="post-title"
                placeholder="标题"
                value={data.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="post-slug">URL Slug（英文/数字/连字符）</Label>
              <div className="flex gap-2">
                <Input
                  id="post-slug"
                  className="font-mono"
                  placeholder="slug（例如 nextjs-blog-guide）"
                  value={data.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    patch({ slug: e.target.value });
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="根据标题重新生成 Slug"
                  aria-label="重新生成 Slug"
                  onClick={() => {
                    const ascii = asciiSlugFromTitle(data.title);
                    const next = ascii || makeFallbackSlug();
                    fallbackSlugRef.current = next;
                    setSlugTouched(false);
                    patch({ slug: next });
                  }}
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="post-summary">文章摘要（留空将自动从正文提取）</Label>
            <Input
              id="post-summary"
              placeholder="简短概述文章核心内容（可选）"
              value={data.summary}
              onChange={(e) => patch({ summary: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="post-cover">封面图片</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="post-cover"
                className="min-w-[200px] flex-1"
                placeholder="https://... 或点击右侧上传"
                value={data.coverUrl}
                onChange={(e) => patch({ coverUrl: e.target.value })}
              />
              <Button
                type="button"
                variant="outline"
                disabled={uploadingCount > 0}
                onClick={() => coverInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                上传封面
              </Button>
              {data.coverUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-red-600 hover:text-red-700 dark:text-red-400"
                  onClick={() => patch({ coverUrl: '' })}
                >
                  <Trash2 className="h-4 w-4" />
                  移除封面
                </Button>
              ) : null}
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadCover(file);
                  e.target.value = '';
                }}
              />
            </div>
            {data.coverUrl ? (
              <SafeImage
                src={data.coverUrl}
                alt="封面预览"
                className="mt-2 h-40 w-full max-w-sm rounded-lg border border-border object-cover"
              />
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="lg:hidden">
          <Tabs value={mobileTab} onValueChange={(v) => setMobileTab(v as 'edit' | 'preview')}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="edit">编辑正文</TabsTrigger>
              <TabsTrigger value="preview">实时预览</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div
            className={cn(
              'flex flex-col rounded-xl border border-border bg-card shadow-sm',
              mobileTab === 'preview' ? 'hidden lg:flex' : 'flex',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
              <div className="flex flex-wrap items-center gap-1">
                {toolbarButtons.map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <Button
                      key={btn.label}
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={btn.action}
                      title={btn.label}
                      aria-label={btn.label}
                    >
                      <Icon className="h-4 w-4" />
                    </Button>
                  );
                })}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="ml-1 h-8"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={uploadingCount > 0}
                >
                  {uploadingCount > 0 ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  插入图片
                </Button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadImage(file);
                    e.target.value = '';
                  }}
                />
              </div>
              <span className="text-xs text-muted-foreground">{wordCount} 字</span>
            </div>
            <Textarea
              ref={textareaRef}
              id="post-content-md"
              aria-label="文章正文 Markdown"
              placeholder="在此撰写 Markdown 正文，支持直接粘贴或拖拽图片上传…"
              className="min-h-[460px] resize-y rounded-none rounded-b-xl border-0 font-mono text-sm leading-6 shadow-none focus-visible:ring-0"
              value={data.contentMd}
              onChange={(e) => patch({ contentMd: e.target.value })}
              onPaste={onPaste}
              onDrop={onDrop}
              onDragOver={(e) => e.preventDefault()}
            />
          </div>

          <div
            className={cn(
              'flex flex-col rounded-xl border border-border bg-card shadow-sm',
              mobileTab === 'edit' ? 'hidden lg:flex' : 'flex',
            )}
          >
            <div className="flex h-[49px] items-center justify-between border-b border-border px-4 text-xs font-medium text-muted-foreground">
              <span>实时预览</span>
              <span>GFM / 代码高亮</span>
            </div>
            <div className="max-h-[540px] min-h-[460px] overflow-y-auto px-5 py-4">
              {preview.trim() ? (
                <MarkdownBody html={preview} />
              ) : (
                <p className="text-sm text-muted-foreground">暂无正文内容，左侧输入 Markdown 后将实时渲染预览。</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">分类与标签</CardTitle>
            <CardDescription>设置文章分类、置顶及标签关联</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="post-category">分类</Label>
              <Select
                value={data.categoryId === '' ? '__none__' : String(data.categoryId)}
                onValueChange={(v) => patch({ categoryId: v === '__none__' ? '' : Number(v) })}
              >
                <SelectTrigger id="post-category">
                  <SelectValue placeholder="选择分类" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">无分类</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <Checkbox
                id="post-pinned"
                checked={data.isPinned}
                onCheckedChange={(checked) => patch({ isPinned: checked === true })}
              />
              <Label htmlFor="post-pinned" className="cursor-pointer font-normal">
                置顶文章（在前台列表优先展示）
              </Label>
            </div>

            <div className="space-y-2">
              <Label>标签（点击切换选中）</Label>
              {tags.length === 0 ? (
                <p className="text-xs text-muted-foreground">暂无标签，可在下方快捷新建。</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const selected = data.tagIds.includes(t.id);
                    return (
                      <Button
                        key={t.id}
                        type="button"
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        className="h-7 rounded-full px-3 text-xs"
                        onClick={() =>
                          patch({
                            tagIds: selected ? data.tagIds.filter((id) => id !== t.id) : [...data.tagIds, t.id],
                          })
                        }
                      >
                        #{t.name}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <Input
                aria-label="快捷新增标签名称"
                className="min-w-[130px] flex-1"
                placeholder="新标签名"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
              />
              <Input
                aria-label="快捷新增标签 slug"
                className="min-w-[140px] flex-1 font-mono"
                placeholder="slug（中文名必填）"
                value={newTagSlug}
                onChange={(e) => setNewTagSlug(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={!newTag.trim() || addingTag}
                onClick={() => void addTag()}
              >
                {addingTag ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                新增
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">SEO 设置（可选）</CardTitle>
            <CardDescription>自定义搜索引擎标题与摘要，留空将沿用文章标题和摘要</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="post-seo-title">SEO 标题</Label>
              <Input
                id="post-seo-title"
                placeholder="自定义 meta title（建议 60 字以内）"
                value={data.seoTitle}
                onChange={(e) => patch({ seoTitle: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="post-seo-desc">SEO 描述</Label>
              <Textarea
                id="post-seo-desc"
                rows={4}
                placeholder="自定义 meta description（建议 160 字以内）"
                value={data.seoDescription}
                onChange={(e) => patch({ seoDescription: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={archiveConfirmOpen}
        title="确认归档下线"
        description={`确认将文章《${data.title || '无标题'}》归档并下线吗？归档后前台将不再公开展示，但可随时重新发布。`}
        confirmText="确认归档"
        onCancel={() => setArchiveConfirmOpen(false)}
        onConfirm={() => {
          setArchiveConfirmOpen(false);
          void submitWithStatus('archived');
        }}
      />
    </form>
  );
}
