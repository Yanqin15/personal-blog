import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '后台登录 · 博客管理',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
