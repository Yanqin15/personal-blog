const API = process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000';

type FetchOpts = {
  tags?: string[];
  revalidate?: number | false;
  cache?: RequestCache;
};

export async function apiServer<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const url = `${API}/api/v1${path}`;
  const init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {};
  if (opts.cache === 'no-store' || opts.revalidate === false) {
    init.cache = 'no-store';
  } else {
    init.next = { revalidate: opts.revalidate ?? 60, tags: opts.tags };
  }
  const res = await fetch(url, init);
  if (res.status === 404) {
    const err = new Error('NOT_FOUND') as Error & { status: number };
    err.status = 404;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function apiServerOrNull<T>(path: string, opts: FetchOpts = {}): Promise<T | null> {
  try {
    return await apiServer<T>(path, opts);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return null;
    throw e;
  }
}
