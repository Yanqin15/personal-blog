export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,32}$/;

export function isValidSlug(slug: string, maxLen = 120): boolean {
  return typeof slug === 'string' && slug.length > 0 && slug.length <= maxLen && SLUG_REGEX.test(slug);
}

export function slugifyAscii(input: string): string | null {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (!slug || !SLUG_REGEX.test(slug)) return null;
  return slug;
}

export function fallbackPostSlug(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  return `post-${y}${m}${d}-${rand}`;
}

export function suggestSlugFromTitle(title: string): string {
  return slugifyAscii(title) ?? fallbackPostSlug();
}
