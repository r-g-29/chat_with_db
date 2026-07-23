'use strict';

import * as React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', label, error, leftIcon, rightIcon, ...props }, ref) => {
    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && (
          <label className="text-xs font-medium tracking-wide text-brand-textMuted select-none">
            {label}
          </label>
        )}
        <div className="relative w-full">
          {leftIcon && (
            <div className="absolute left-4 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none text-brand-textMuted dark:text-brand-textMuted/75">
              {leftIcon}
            </div>
          )}
          <input
            type={type}
            className={twMerge(
              clsx(
                'flex h-10 w-full rounded-lg border border-brand-border bg-brand-input py-2 text-sm text-brand-text placeholder-brand-textMuted/40 transition-all duration-200 file:border-0 file:bg-transparent file:text-sm file:font-medium focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/20 focus:scale-[1.01] focus:shadow-[0_0_15px_rgba(99,102,241,0.12)] disabled:cursor-not-allowed disabled:opacity-50 disabled:scale-100',
                {
                  'pl-11': leftIcon,
                  'pr-11': rightIcon,
                  'px-3.5': !leftIcon,
                  'border-red-500/40 focus:border-red-500 focus:ring-red-500/20 focus:shadow-[0_0_15px_rgba(239,68,68,0.12)]': error,
                }
              ),
              className
            )}
            ref={ref}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <p className="text-xs text-red-500 dark:text-red-400 font-medium tracking-wide mt-0.5">{error}</p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';

export { Input };
