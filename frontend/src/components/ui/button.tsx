// shadcn/ui-style button: Radix Slot + class-variance-authority.
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

const variants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-[13px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-fg text-bg hover:opacity-90",
        secondary: "border border-line bg-panel hover:bg-raised",
        ghost: "text-muted hover:bg-raised hover:text-fg",
        danger: "border border-bad/40 text-bad hover:bg-bad/10",
      },
      size: { sm: "h-7 px-2.5", md: "h-8 px-3", icon: "size-8" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, type = "button", ...props }: Props) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(variants({ variant, size }), className)} {...(asChild ? {} : { type })} {...props} />;
}
