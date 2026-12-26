export const DRAFT_PREFIX = 'blog_draft_v1:';

export type DraftPayload<T> = {
  savedAt: number;
  baseVersion: number;
  data: T;
};

export function draftKey(postId?: number) {
  return postId ? `${DRAFT_PREFIX}post:${postId}` : `${DRAFT_PREFIX}new`;
}

export function readDraft<T>(key: string): DraftPayload<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftPayload<T>;
    if (!parsed || typeof parsed !== 'object' || parsed.data === undefined) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, payload: DraftPayload<T>) {
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // private mode / disabled storage: degrade silently
  }
}

export function removeDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function clearAllDrafts() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DRAFT_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function draftsEqual(a: unknown, b: unknown) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}
