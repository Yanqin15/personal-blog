'use client';

import { useEffect, useRef } from 'react';

export function MarkdownBody({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.classList.contains('code-copy')) return;
      const wrap = target.closest('.code-block');
      const code = wrap?.querySelector('code')?.textContent || '';
      try {
        await navigator.clipboard.writeText(code);
        target.textContent = '已复制';
        setTimeout(() => {
          target.textContent = '复制';
        }, 1200);
      } catch {
        target.textContent = '复制失败';
      }
    };
    root.addEventListener('click', onClick);
    root.querySelectorAll('img').forEach((img) => {
      const fail = () => {
        const placeholder = document.createElement('div');
        placeholder.className =
          'my-4 flex h-32 items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-500 dark:bg-slate-800';
        placeholder.textContent = '图片不可用';
        img.replaceWith(placeholder);
      };
      img.addEventListener('error', fail);
      if (img.complete && img.naturalWidth === 0) fail();
    });
    return () => root.removeEventListener('click', onClick);
  }, [html]);

  return <div ref={ref} className="prose-blog" dangerouslySetInnerHTML={{ __html: html }} />;
}
