import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary:
          'bg-[#F59E0B] text-[#09090B] font-semibold hover:bg-[#FBBF24]',
        secondary:
          'border border-white/[0.08] bg-[#18181B] text-[#FAFAFA] hover:bg-[#222226]',
        subtle:
          'border border-white/10 bg-white/[0.06] text-[#FAFAFA] hover:bg-white/[0.11]',
        ghost:
          'text-[#A1A1AA] hover:bg-[#222226] hover:text-[#FAFAFA]',
        destructive:
          'border border-white/[0.08] bg-[#18181B] text-[#F43F5E] hover:bg-[#222226]',
        destructiveSolid:
          'bg-[#F43F5E] text-[#FAFAFA] font-semibold hover:bg-[#FB7185]',
      },
      size: {
        xs: 'h-7 px-2.5 text-xs',
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-3.5 text-[13px]',
        icon: 'h-8 w-8 p-0',
        iconSm: 'h-7 w-7 p-0',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'sm',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
