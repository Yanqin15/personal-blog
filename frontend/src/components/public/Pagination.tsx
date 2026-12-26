import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Pagination as P } from '@/lib/types';
import { Button } from '@/components/ui/button';

export function Pagination({ pagination, basePath }: { pagination: P; basePath: string }) {
  if (pagination.totalPages <= 1) {
    return pagination.total > 0 ? (
      <div className="mt-6 text-right text-xs text-muted-foreground">共 {pagination.total} 条</div>
    ) : null;
  }

  const isFirst = pagination.page <= 1;
  const isLast = pagination.page >= pagination.totalPages;
  const prev = Math.max(1, pagination.page - 1);
  const next = Math.min(pagination.totalPages, pagination.page + 1);
  const join = basePath.includes('?') ? '&' : '?';

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="text-xs text-muted-foreground">
        共 {pagination.total} 条 · 第 {pagination.page} / {pagination.totalPages} 页
      </div>
      <div className="flex items-center gap-2">
        {isFirst ? (
          <Button type="button" variant="outline" size="sm" disabled aria-disabled="true">
            <ChevronLeft className="h-4 w-4" />
            上一页
          </Button>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href={`${basePath}${join}page=${prev}`}>
              <ChevronLeft className="h-4 w-4" />
              上一页
            </Link>
          </Button>
        )}

        {isLast ? (
          <Button type="button" variant="outline" size="sm" disabled aria-disabled="true">
            下一页
            <ChevronRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href={`${basePath}${join}page=${next}`}>
              下一页
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
