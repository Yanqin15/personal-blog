'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="切换深浅色" disabled>
        <span className="h-4 w-4" />
      </Button>
    );
  }

  const dark = resolvedTheme === 'dark';
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-9 w-9"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
      title={dark ? '切换到浅色模式' : '切换到深色模式'}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
