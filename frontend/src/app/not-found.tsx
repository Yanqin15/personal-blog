import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold text-foreground">页面不存在</h1>
      <p className="mt-3 text-muted-foreground">请求的资源不存在</p>
      <Link href="/" className="mt-6 underline">
        返回首页
      </Link>
    </main>
  );
}
