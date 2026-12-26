import Link from 'next/link';
import { formatSiteDate } from '@/lib/datetime';
import type { PostListItem } from '@/lib/types';
import { SafeImage } from './SafeImage';

export function PostCard({ post }: { post: PostListItem }) {
  return (
    <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      {post.coverUrl ? (
        <SafeImage src={post.coverUrl} alt={post.title} className="mb-3 h-40 w-full rounded-lg object-cover" />
      ) : null}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        {post.isPinned ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">置顶</span> : null}
        {post.publishedAt ? <time>{formatSiteDate(post.publishedAt)}</time> : null}
        {post.category ? <Link href={`/categories/${post.category.slug}`}>{post.category.name}</Link> : null}
      </div>
      <h2 className="text-xl font-semibold">
        <Link href={`/posts/${post.slug}`}>{post.title}</Link>
      </h2>
      <p className="mt-2 break-words text-sm text-slate-600 dark:text-slate-300">{post.summary}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {post.tags.map((tag) => (
          <Link key={tag.id} href={`/tags/${tag.slug}`} className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
            #{tag.name}
          </Link>
        ))}
      </div>
    </article>
  );
}
