'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Download, Link2, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { useDebouncedCallback } from 'use-debounce';
import { apiClient } from '@/lib/api-client';
import { notifySaveResult } from '@/lib/cache-toast';
import { draftsEqual } from '@/lib/draft-storage';
import { formatApiError } from '@/lib/error-message';
import { renderMarkdown } from '@/lib/markdown';
import type { CacheMeta, SiteSettings } from '@/lib/types';
import { MarkdownBody } from '@/components/public/MarkdownBody';
import { useUnsavedChanges } from '@/components/admin/UnsavedChangesContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type SocialLinkItem = { _id: string; name: string; url: string };

type SettingsFormState = Omit<SiteSettings, 'socialLinks'> & {
  socialLinks: SocialLinkItem[];
};

function toPayload(state: SettingsFormState): SiteSettings {
  return {
    siteTitle: state.siteTitle,
    siteSubtitle: state.siteSubtitle,
    siteUrl: state.siteUrl,
    defaultSeoDescription: state.defaultSeoDescription,
    aboutContentMd: state.aboutContentMd,
    footerText: state.footerText,
    socialLinks: state.socialLinks.map(({ name, url }) => ({ name, url })),
  };
}

export default function AdminSettingsPage() {
  const { setDirty } = useUnsavedChanges();
  const nextIdRef = useRef(1);
  const makeLinkId = useCallback(() => `link-${nextIdRef.current++}`, []);

  const [form, setForm] = useState<SettingsFormState>({
    siteTitle: '',
    siteSubtitle: '',
    siteUrl: '',
    defaultSeoDescription: '',
    aboutContentMd: '',
    footerText: '',
    socialLinks: [],
  });
  const [baseline, setBaseline] = useState<SiteSettings | null>(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [aboutTab, setAboutTab] = useState<'edit' | 'preview'>('edit');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const payload = useMemo(() => toPayload(form), [form]);
  const isDirty = Boolean(baseline) && !loadError && !draftsEqual(payload, baseline);

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setError('');
    try {
      const row = await apiClient<SiteSettings>('/admin/settings');
      const normalizedLinks = Array.isArray(row.socialLinks) ? row.socialLinks : [];
      const nextBaseline: SiteSettings = {
        siteTitle: row.siteTitle || '',
        siteSubtitle: row.siteSubtitle || '',
        siteUrl: row.siteUrl || '',
        defaultSeoDescription: row.defaultSeoDescription || '',
        aboutContentMd: row.aboutContentMd || '',
        footerText: row.footerText || '',
        socialLinks: normalizedLinks.map((l) => ({ name: l.name || '', url: l.url || '' })),
      };
      setBaseline(nextBaseline);
      setForm({
        ...nextBaseline,
        socialLinks: nextBaseline.socialLinks.map((l) => ({ ...l, _id: makeLinkId() })),
      });
    } catch (e) {
      setLoadError(formatApiError(e, '站点设置加载失败'));
    } finally {
      setLoading(false);
    }
  }, [makeLinkId]);

  useEffect(() => {
    void load();
  }, [load]);

  const renderSeqRef = useRef(0);
  const renderPreview = useDebouncedCallback((md: string) => {
    const seq = ++renderSeqRef.current;
    renderMarkdown(md).then((r) => {
      if (seq === renderSeqRef.current) setPreview(r.html);
    });
  }, 200);

  useEffect(() => {
    renderPreview(form.aboutContentMd || '');
  }, [form.aboutContentMd, renderPreview]);

  function updateLink(id: string, patch: Partial<Omit<SocialLinkItem, '_id'>>) {
    setForm((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.map((link) => (link._id === id ? { ...link, ...patch } : link)),
    }));
  }

  async function downloadExport() {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try {
      const res = await fetch('/api/v1/admin/export', { credentials: 'include' });
      if (res.status === 401) {
        window.location.replace(`/admin/login?redirect=${encodeURIComponent('/admin/settings')}`);
        return;
      }
      if (!res.ok) {
        throw new Error('导出失败');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `blog-export-${stamp}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(formatApiError(err, '导出失败'));
    } finally {
      setExporting(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending || loadError || loading) return;

    if (!form.siteTitle.trim()) {
      setError('请填写站点标题');
      return;
    }
    if (!form.siteUrl.trim()) {
      setError('请填写站点 URL（例如 https://example.com）');
      return;
    }

    setPending(true);
    setError('');
    try {
      const saved = await apiClient<SiteSettings & CacheMeta>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const normalizedLinks = Array.isArray(saved.socialLinks) ? saved.socialLinks : [];
      const nextBaseline: SiteSettings = {
        siteTitle: saved.siteTitle || '',
        siteSubtitle: saved.siteSubtitle || '',
        siteUrl: saved.siteUrl || '',
        defaultSeoDescription: saved.defaultSeoDescription || '',
        aboutContentMd: saved.aboutContentMd || '',
        footerText: saved.footerText || '',
        socialLinks: normalizedLinks.map((l) => ({ name: l.name || '', url: l.url || '' })),
      };
      setBaseline(nextBaseline);
      setForm({
        ...nextBaseline,
        socialLinks: nextBaseline.socialLinks.map((l) => ({ ...l, _id: makeLinkId() })),
      });
      notifySaveResult(saved, '站点设置已保存');
    } catch (err) {
      setError(formatApiError(err, '保存设置失败'));
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">站点设置</h1>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>加载失败，已禁止提交以防覆盖配置</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" />
              重新加载
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const aboutEditor = (
    <Textarea
      id="about-content-md"
      aria-label="关于页 Markdown 内容"
      className="min-h-[280px] font-mono text-sm leading-6"
      placeholder="支持 Markdown 语法编写个人介绍与联系方式…"
      value={form.aboutContentMd || ''}
      onChange={(e) => setForm({ ...form, aboutContentMd: e.target.value })}
    />
  );

  const aboutPreview = (
    <div className="max-h-[360px] min-h-[280px] overflow-y-auto rounded-md border border-border bg-background p-4">
      {preview.trim() ? (
        <MarkdownBody html={preview} />
      ) : (
        <p className="text-sm text-muted-foreground">暂无关于页内容，编辑后此处将实时预览。</p>
      )}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">站点设置</h1>
          <p className="mt-1 text-sm text-muted-foreground">配置站点名称、SEO 默认信息、社交链接与关于页内容</p>
        </div>
        <div className="flex items-center gap-3">
          {isDirty ? (
            <span className="text-xs text-amber-600 dark:text-amber-400">有未保存修改</span>
          ) : (
            <span className="text-xs text-muted-foreground">已同步</span>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {pending ? '保存中…' : '保存设置'}
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">基础信息</CardTitle>
          <CardDescription>展示在前台导航栏、浏览器标题及 RSS/Sitemap 中的核心信息</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="site-title">站点标题</Label>
              <Input
                id="site-title"
                placeholder="例如：个人技术博客"
                value={form.siteTitle}
                onChange={(e) => setForm({ ...form, siteTitle: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="site-subtitle">站点副标题</Label>
              <Input
                id="site-subtitle"
                placeholder="一句话简介（可选）"
                value={form.siteSubtitle || ''}
                onChange={(e) => setForm({ ...form, siteSubtitle: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="site-url">站点 URL</Label>
              <Input
                id="site-url"
                className="font-mono"
                placeholder="https://your-blog.com"
                value={form.siteUrl}
                onChange={(e) => setForm({ ...form, siteUrl: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="footer-text">页脚文案</Label>
              <Input
                id="footer-text"
                placeholder="例如：© 2026 My Tech Blog"
                value={form.footerText || ''}
                onChange={(e) => setForm({ ...form, footerText: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="default-seo">默认 SEO 描述</Label>
            <Textarea
              id="default-seo"
              rows={2}
              placeholder="用于首页与未单独配置 SEO 描述的页面"
              value={form.defaultSeoDescription || ''}
              onChange={(e) => setForm({ ...form, defaultSeoDescription: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">社交链接</CardTitle>
            <CardDescription className="mt-1">展示在前台页脚或个人名片中的外部链接（支持 http/https/mailto）</CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                socialLinks: [...prev.socialLinks, { _id: makeLinkId(), name: '', url: '' }],
              }))
            }
          >
            <Plus className="h-4 w-4" />
            新增一行
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {form.socialLinks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
              <Link2 className="mb-2 h-6 w-6 opacity-60" />
              暂无社交链接，点击右上角“新增一行”添加 GitHub、Email 等链接。
            </div>
          ) : (
            form.socialLinks.map((link) => (
              <div key={link._id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  aria-label="社交链接名称"
                  className="sm:w-44"
                  placeholder="名称（如 GitHub）"
                  value={link.name}
                  onChange={(e) => updateLink(link._id, { name: e.target.value })}
                />
                <Input
                  aria-label="社交链接 URL"
                  className="flex-1 font-mono"
                  placeholder="https://github.com/..."
                  value={link.url}
                  onChange={(e) => updateLink(link._id, { url: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-end text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50 sm:self-auto"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      socialLinks: prev.socialLinks.filter((item) => item._id !== link._id),
                    }))
                  }
                >
                  <Trash2 className="h-4 w-4" />
                  删除
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">全站内容导出</CardTitle>
          <CardDescription>一键下载 ZIP，包含草稿/已发布/已归档文章、分类、标签与站点设置。不含账号、令牌或环境变量密钥。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {exportError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{exportError}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="button" variant="outline" onClick={() => void downloadExport()} disabled={exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? '导出中…' : '下载导出包'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">关于页内容</CardTitle>
          <CardDescription>使用 Markdown 编写博客的“关于”页面</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="hidden gap-4 lg:grid lg:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="about-content-md">Markdown 原文</Label>
              {aboutEditor}
            </div>
            <div className="space-y-2">
              <Label>实时预览</Label>
              {aboutPreview}
            </div>
          </div>

          <div className="lg:hidden">
            <Tabs value={aboutTab} onValueChange={(v) => setAboutTab(v as 'edit' | 'preview')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="edit">编辑</TabsTrigger>
                <TabsTrigger value="preview">预览</TabsTrigger>
              </TabsList>
              <TabsContent value="edit">{aboutEditor}</TabsContent>
              <TabsContent value="preview">{aboutPreview}</TabsContent>
            </Tabs>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {pending ? '保存中…' : '保存全部设置'}
        </Button>
      </div>
    </form>
  );
}
