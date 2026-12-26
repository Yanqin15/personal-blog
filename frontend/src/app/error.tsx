'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold">页面出错了</h1>
      <p className="mt-3 text-muted-foreground">请稍后重试</p>
      <Button type="button" variant="outline" onClick={reset} className="mt-6">
        重试
      </Button>
    </main>
  );
}
