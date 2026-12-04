'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[.98] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-b from-[#c9a26a] to-[#b88a4e] text-[#1a1208] shadow-lg shadow-amber-950/30 hover:brightness-105 hover:shadow-amber-950/40',
        secondary:
          'border border-white/10 bg-white/[.04] text-stone-100 hover:border-white/20 hover:bg-white/[.07]',
        outline:
          'border border-white/15 bg-transparent text-stone-200 hover:border-gold/50 hover:bg-gold/[.06] hover:text-gold-soft',
        ghost: 'text-stone-300 hover:bg-white/[.06] hover:text-cream',
        subtleGold:
          'border border-gold/30 bg-gold/10 text-gold-soft hover:border-gold/50 hover:bg-gold/15',
      },
      size: {
        sm: 'h-9 rounded-lg px-3.5 text-sm',
        md: 'h-10 px-4 text-base',
        lg: 'h-11 px-5 text-base',
        icon: 'h-10 w-10 rounded-lg',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { buttonVariants };
