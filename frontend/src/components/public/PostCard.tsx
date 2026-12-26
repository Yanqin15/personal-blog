import Link from 'next/link';
import { formatSiteDate } from '@/lib/datetime';
import type { PostListItem } from '@/lib/types';
import { SafeImage } from './SafeImage';

export function PostCard({ post }: { post: PostListItem }) {
  return (
    <article className="rounded-xl border border-border bg-card p-4 text-card-foreground">
      {post.coverUrl ? (
        <SafeImage src={post.coverUrl} alt={post.title} className="mb-3 h-40 w-full rounded-lg object-cover" />
      ) : null}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {post.isPinned ? <span className="rounded bg-secondary px-1.5 py-0.5 text-secondary-foreground">置顶</span> : null}
        {post.publishedAt ? <time>{formatSiteDate(post.publishedAt)}</time> : null}
        {post.category ? <Link href={`/categories/${post.category.slug}`}>{post.category.name}</Link> : null}
      </div>
      <h2 className="text-xl font-semibold">
        <Link href={`/posts/${post.slug}`}>{post.title}</Link>
      </h2>
      <p className="mt-2 break-words text-sm text-muted-foreground">{post.summary}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {post.tags.map((tag) => (
          <Link key={tag.id} href={`/tags/${tag.slug}`} className="rounded bg-muted px-2 py-0.5 text-muted-foreground">
            #{tag.name}
          </Link>
        ))}
      </div>
    </article>
  );
}
