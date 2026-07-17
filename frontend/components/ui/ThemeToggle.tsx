'use strict';

'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const storedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (storedTheme) {
      setTheme(storedTheme);
    } else {
      const hasDark = document.documentElement.classList.contains('dark');
      setTheme(hasDark ? 'dark' : 'light');
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
    
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  if (!mounted) {
    return (
      <div className="w-9 h-9 rounded-lg border border-brand-border bg-brand-card flex items-center justify-center shrink-0" />
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="w-9 h-9 rounded-lg border border-brand-border bg-brand-card hover:bg-brand-input text-brand-textMuted hover:text-brand-text flex items-center justify-center transition-colors duration-200 cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-brand-accent/50"
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? (
        <Moon className="w-4.5 h-4.5 text-indigo-400 animate-slideFade" />
      ) : (
        <Sun className="w-4.5 h-4.5 text-amber-500 animate-slideFade" />
      )}
    </button>
  );
}
