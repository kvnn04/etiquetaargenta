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
        'h-11 w-full rounded-lg border bg-[#232120] px-3 text-base text-foreground shadow-sm shadow-black/20 outline-none transition placeholder:text-muted-soft hover:border-[rgba(244,241,234,0.24)] focus:border-accent focus:ring-2 focus:ring-accent',
        invalid
          ? 'border-danger/60 focus:border-danger focus:ring-danger/30'
          : 'border-[rgba(244,241,234,0.16)]',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
