'use client';

import { useEffect } from 'react';

export function ViewCounter({ slug }: { slug: string }) {
  useEffect(() => {
    fetch(`/api/v1/posts/${encodeURIComponent(slug)}/views`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => undefined);
  }, [slug]);
  return null;
}
