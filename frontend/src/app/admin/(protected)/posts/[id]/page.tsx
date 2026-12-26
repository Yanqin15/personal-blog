import { notFound } from 'next/navigation';
import { PostEditor } from '@/components/admin/PostEditor';

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">编辑文章</h1>
        <p className="mt-1 text-sm text-muted-foreground">快捷键 Ctrl/Cmd + S 可快速保存当前状态</p>
      </div>
      <PostEditor postId={Number(id)} />
    </div>
  );
}
