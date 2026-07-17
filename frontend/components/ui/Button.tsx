'use strict';

import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={twMerge(
          clsx(
            // Base styles with responsive hover and tap scaling
            'inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-brand-accent/50 focus:ring-offset-2 focus:ring-offset-brand-bg hover:scale-[1.015] hover:-translate-y-0.5 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer',
            {
              // Variant styles
              'bg-gradient-to-r from-brand-accent to-brand-accentViolet text-white border border-transparent shadow-[0_0_20px_rgba(99,102,241,0.15)] hover:shadow-[0_0_25px_rgba(99,102,241,0.3)] hover:brightness-110':
                variant === 'primary',
              'bg-brand-card hover:bg-brand-input text-brand-text border border-brand-border hover:border-brand-border/80':
                variant === 'secondary',
              'bg-transparent border border-brand-border hover:bg-brand-card text-brand-text hover:border-brand-accent/50':
                variant === 'outline',
              'bg-transparent text-brand-textMuted hover:text-brand-text hover:bg-brand-card':
                variant === 'ghost',
              'bg-red-500/10 hover:bg-red-500/20 text-red-500 dark:text-red-400 border border-red-500/20 dark:border-red-500/30':
                variant === 'danger',
            },
            {
              // Size styles
              'px-3 py-1.5 text-xs': size === 'sm',
              'px-4 py-2.5 text-sm': size === 'md',
              'px-6 py-3.5 text-base': size === 'lg',
            },
            className
          )
        )}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';

export { Button };
