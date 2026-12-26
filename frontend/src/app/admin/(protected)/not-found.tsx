import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminNotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-md items-center justify-center">
      <Card className="w-full text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <FileQuestion className="h-5 w-5" />
          </div>
          <CardTitle>后台资源不存在</CardTitle>
          <CardDescription>请求的文章或后台页面不存在，可能已被删除或链接有误。</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center gap-2">
          <Button asChild>
            <Link href="/admin/posts">返回文章列表</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin">返回概览</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
