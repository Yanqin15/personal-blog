import { ClientApiError } from './api-client';

export function formatApiError(err: unknown, fallback = '操作失败'): string {
  if (!(err instanceof ClientApiError)) {
    return err instanceof Error && err.message ? err.message : fallback;
  }

  if (err.code === 'CATEGORY_NOT_EMPTY') {
    const count =
      err.details && typeof err.details === 'object' && 'postCount' in err.details
        ? Number((err.details as { postCount?: unknown }).postCount)
        : null;
    if (count && Number.isFinite(count)) {
      return `该分类下仍有 ${count} 篇文章，请先移出或修改这些文章的分类后再删除。`;
    }
    return '该分类下仍有文章，无法删除。';
  }

  if (err.code === 'TOO_MANY_REQUESTS') {
    const retryAfter = extractRetryAfter(err);
    if (retryAfter) {
      return `登录尝试过于频繁，请在 ${retryAfter} 秒后重试。`;
    }
    return err.message || '请求过于频繁，请稍后再试。';
  }

  if (Array.isArray(err.details) && err.details.length > 0) {
    const first = err.details.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    if (first.length > 0) {
      return `${err.message || fallback}：${first.slice(0, 2).join('；')}`;
    }
  }

  return err.message || fallback;
}

export function extractRetryAfter(err: unknown): number | null {
  if (!(err instanceof ClientApiError)) return null;
  if (err.statusCode !== 429 && err.code !== 'TOO_MANY_REQUESTS') return null;
  if (err.details && typeof err.details === 'object' && 'retryAfter' in err.details) {
    const sec = Number((err.details as { retryAfter?: unknown }).retryAfter);
    if (Number.isFinite(sec) && sec > 0) return Math.ceil(sec);
  }
  return null;
}

export const POST_STATUS_META: Record<
  'draft' | 'published' | 'archived',
  { label: string; badgeClass: string }
> = {
  published: {
    label: '已发布',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  draft: {
    label: '草稿',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  },
  archived: {
    label: '已归档',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export function getPostStatusMeta(status: string) {
  if (status === 'published' || status === 'draft' || status === 'archived') {
    return POST_STATUS_META[status];
  }
  return {
    label: status,
    badgeClass: 'border-border bg-muted text-muted-foreground',
  };
}
