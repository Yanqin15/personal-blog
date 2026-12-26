import { PostEditor } from '@/components/admin/PostEditor';

export default function NewPostPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">新建文章</h1>
        <p className="mt-1 text-sm text-muted-foreground">支持 Markdown 实时预览、拖拽/粘贴上传图片、Ctrl/Cmd + S 快捷保存与本地草稿自动保存</p>
      </div>
      <PostEditor />
    </div>
  );
}
