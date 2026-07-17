'use strict';

import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'info';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold select-none border transition-colors duration-200',
          {
            'bg-brand-accent/10 border-brand-accent/30 text-indigo-600 dark:text-indigo-300': 
              variant === 'default',
            'bg-brand-card border-brand-border text-brand-textMuted': 
              variant === 'secondary',
            'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400': 
              variant === 'success',
            'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400': 
              variant === 'warning',
            'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400': 
              variant === 'danger',
            'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400': 
              variant === 'info',
          }
        ),
        className
      )}
      {...props}
    />
  );
}
