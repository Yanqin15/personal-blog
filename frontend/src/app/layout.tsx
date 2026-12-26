import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/public/ThemeProvider';
import './globals.css';
import 'highlight.js/styles/github-dark.css';

export const metadata: Metadata = {
  title: '个人技术博客',
  description: '个人技术博客',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-ink-50 text-ink-900 antialiased dark:bg-ink-900 dark:text-ink-50">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
