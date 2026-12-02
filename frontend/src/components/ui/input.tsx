import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

const base =
  "w-full rounded-md border border-line bg-bg px-2.5 text-[13px] text-fg placeholder:text-muted/70 hover:border-line-strong aria-invalid:border-bad disabled:opacity-50";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cn(base, "h-8", className)} {...props} />,
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => <select ref={ref} className={cn(base, "h-8", className)} {...props} />,
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => <textarea ref={ref} className={cn(base, "py-1.5", className)} {...props} />,
);

Input.displayName = "Input";
Select.displayName = "Select";
Textarea.displayName = "Textarea";
