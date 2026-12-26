'use client';

import { useEffect, useMemo, useState } from 'react';
import type { TocItem } from '@/lib/markdown';
import { cn } from '@/lib/utils';

export function TableOfContents({
  items,
  collapsible = false,
}: {
  items: TocItem[];
  collapsible?: boolean;
}) {
  const [activeId, setActiveId] = useState(items[0]?.id || '');
  const ids = useMemo(() => items.map((item) => item.id), [items]);

  useEffect(() => {
    if (!ids.length) return;
    const headings = ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (!headings.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: [0, 1] },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [ids]);

  const list = (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item.id} className={item.level === 3 ? 'pl-3' : ''}>
          <a
            href={`#${item.id}`}
            className={cn(
              'block rounded px-1 py-0.5 text-muted-foreground hover:text-foreground',
              activeId === item.id && 'bg-accent font-medium text-accent-foreground',
            )}
          >
            {item.text}
          </a>
        </li>
      ))}
    </ul>
  );

  if (items.length === 0) {
    return <p className="text-muted-foreground">无目录</p>;
  }

  if (collapsible) {
    return (
      <nav aria-label="文章目录">
        <details className="rounded-lg border border-border bg-card p-3">
          <summary className="cursor-pointer font-semibold">目录</summary>
          <div className="mt-2">{list}</div>
        </details>
      </nav>
    );
  }

  return (
    <nav aria-label="文章目录">
      <h2 className="mb-2 font-semibold">目录</h2>
      {list}
    </nav>
  );
}
