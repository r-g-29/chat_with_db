'use strict';
'use client';

import React, { useState, useRef, KeyboardEvent, ClipboardEvent } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface OTPInputProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}

export function OTPInput({ length = 6, value, onChange, className, disabled = false }: OTPInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>(Array(length).fill(null));

  const focusInput = (index: number) => {
    if (index >= 0 && index < length) {
      inputRefs.current[index]?.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (disabled) return;
    
    if (e.key === 'Backspace') {
      e.preventDefault();
      const chars = value.split('');
      if (chars[index]) {
        // Clear current
        chars[index] = '';
        onChange(chars.join(''));
      } else {
        // Clear previous and focus it
        if (index > 0) {
          chars[index - 1] = '';
          onChange(chars.join(''));
          focusInput(index - 1);
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusInput(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusInput(index + 1);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
    if (disabled) return;
    
    const val = e.target.value;
    if (!/^[0-9]$/.test(val)) return;

    const chars = value.split('').slice(0, length);
    // Pad array if needed
    while (chars.length < length) chars.push('');
    
    chars[index] = val;
    onChange(chars.join(''));

    // Move to next
    if (index < length - 1) {
      focusInput(index + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim().replace(/[^0-9]/g, '');
    if (!pasted) return;

    const chars = pasted.slice(0, length).split('');
    onChange(chars.join(''));
    focusInput(Math.min(chars.length, length - 1));
  };

  return (
    <div className={twMerge(clsx("flex items-center gap-2 sm:gap-3 justify-center", className))}>
      {Array.from({ length }).map((_, index) => {
        const char = value[index] || '';
        return (
          <input
            key={index}
            ref={(el) => { inputRefs.current[index] = el; }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={char}
            disabled={disabled}
            onChange={(e) => handleChange(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onPaste={index === 0 ? handlePaste : undefined}
            onFocus={(e) => e.target.select()}
            className={twMerge(
              clsx(
                "w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-extrabold rounded-xl border bg-brand-input transition-all duration-200 outline-none",
                "focus:ring-2 focus:ring-brand-accent/50 focus:border-brand-accent/50",
                char ? "border-brand-accent/40 text-brand-text" : "border-brand-border text-brand-textMuted/50",
                disabled && "opacity-50 cursor-not-allowed"
              )
            )}
          />
        );
      })}
    </div>
  );
}
