'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[.98] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-[#FFF9F5] shadow-sm shadow-accent/20 hover:bg-accent-strong hover:shadow-md hover:shadow-accent/25',
        secondary:
          'border border-line bg-surface text-foreground shadow-sm shadow-black/20 hover:border-line-strong hover:bg-panel-raised',
        outline:
          'border border-line-strong bg-transparent text-foreground hover:border-accent/40 hover:bg-accent/[.06] hover:text-accent',
        ghost: 'text-muted hover:bg-foreground/[.05] hover:text-foreground',
        subtleGold:
          'border border-accent/20 bg-accent/[.08] text-accent hover:border-accent/35 hover:bg-accent/[.12]',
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
