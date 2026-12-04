'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-11 w-full rounded-lg border bg-black/30 px-3 text-base text-cream outline-none transition placeholder:text-stone-500 hover:border-white/20 focus:border-gold/60 focus:ring-2 focus:ring-gold/15',
        invalid
          ? 'border-red-500/60 focus:border-red-400 focus:ring-red-500/15'
          : 'border-white/10',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
