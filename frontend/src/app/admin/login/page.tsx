'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { extractRetryAfter, formatApiError } from '@/lib/error-message';
import { ThemeToggle } from '@/components/public/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';

function safeAdminRedirect(raw: string | null): string {
  if (!raw) return '/admin';
  const value = raw.trim();
  if (!value.startsWith('/admin')) return '/admin';
  const lower = value.toLowerCase();
  if (value.includes('//') || value.includes('\\') || lower.includes('http:') || lower.includes('https:')) {
    return '/admin';
  }
  return value;
}

function RedirectSync({ onChange }: { onChange: (target: string) => void }) {
  const params = useSearchParams();
  const redirect = params.get('redirect');
  useEffect(() => {
    onChange(safeAdminRedirect(redirect));
  }, [redirect, onChange]);
  return null;
}

export default function LoginPage() {
  const router = useRouter();
  const [redirectTo, setRedirectTo] = useState('/admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending || cooldown > 0) return;

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError('请输入用户名');
      return;
    }
    if (!password) {
      setError('请输入密码');
      return;
    }

    setPending(true);
    setError('');
    try {
      await apiClient('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: trimmedUser, password }),
      });
      router.replace(redirectTo);
      router.refresh();
    } catch (err) {
      const retryAfter = extractRetryAfter(err);
      if (retryAfter) {
        setCooldown(retryAfter);
      }
      setError(formatApiError(err, '登录失败，请检查账号或密码'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Suspense fallback={null}>
        <RedirectSync onChange={setRedirectTo} />
      </Suspense>

      <main className="w-full max-w-md">
        <Card className="shadow-md">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <Lock className="h-5 w-5" />
            </div>
            <CardTitle className="text-2xl">博客后台登录</CardTitle>
            <CardDescription>使用管理员账号登录以管理文章、分类与站点设置</CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="login-username">用户名</Label>
                <Input
                  id="login-username"
                  name="username"
                  autoComplete="username"
                  autoFocus
                  required
                  placeholder="请输入用户名（如 admin）"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-password">密码</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder="请输入密码"
                    className="pr-10"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                  />
                  <span
                    role="button"
                    tabIndex={0}
                    className="absolute right-0 top-0 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setShowPassword((prev) => !prev)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setShowPassword((prev) => !prev);
                      }
                    }}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </span>
                </div>
              </div>

              {error ? (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    {cooldown > 0 ? `登录尝试过于频繁，请等待 ${cooldown} 秒后再试。` : error}
                  </AlertDescription>
                </Alert>
              ) : null}

              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={pending || cooldown > 0}
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {pending ? '登录中…' : cooldown > 0 ? `请稍候 (${cooldown}s)` : '登录'}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="justify-center border-t border-border pt-4 text-xs text-muted-foreground">
            仅限站点管理员访问
          </CardFooter>
        </Card>
      </main>

      <div className="fixed right-4 top-4 flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/">
            <ArrowLeft className="h-4 w-4" />
            返回博客
          </Link>
        </Button>
        <ThemeToggle />
      </div>
    </div>
  );
}
