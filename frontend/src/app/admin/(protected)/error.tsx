'use client';

import Link from 'next/link';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-md items-center justify-center">
      <Card className="w-full text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
            <AlertCircle className="h-5 w-5" />
          </div>
          <CardTitle>后台页面出错了</CardTitle>
          <CardDescription>加载当前后台模块时出现异常，请重试或返回概览页。</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center gap-2">
          <Button type="button" onClick={reset}>
            <RefreshCw className="h-4 w-4" />
            重试
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin">返回概览</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
