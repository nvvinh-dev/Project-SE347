"use client";

import Link from "next/link";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";
import type { ButtonProps } from "./Button";

export interface LinkButtonProps extends ComponentPropsWithoutRef<typeof Link> {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  disabled?: boolean;
}

const variants = {
  primary: "border-transparent bg-brand text-white hover:bg-brand-hover active:bg-brand-active",
  secondary: "border-border bg-card text-foreground hover:bg-background",
  destructive: "border-transparent bg-danger text-white hover:bg-danger/90 active:bg-danger/80",
  outline: "border-brand bg-card text-brand hover:bg-brand-subtle active:bg-brand-border/40",
  ghost: "border-transparent text-muted hover:bg-background hover:text-foreground",
} satisfies Record<NonNullable<ButtonProps["variant"]>, string>;

const sizes = {
  sm: "min-h-9 gap-1.5 px-3 text-xs",
  md: "min-h-10 gap-2 px-4 text-sm",
  lg: "min-h-11 gap-2.5 px-5 text-base",
} satisfies Record<NonNullable<ButtonProps["size"]>, string>;

export const LinkButton = forwardRef<HTMLAnchorElement, LinkButtonProps>(
  ({ variant = "secondary", size = "sm", disabled = false, className, tabIndex,
    onClick, onAuxClick, onNavigate, ...props }, ref) => (
    <Link {...props} ref={ref}
      className={cn(
        "inline-flex items-center justify-center rounded-lg border font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand",
        variants[variant], sizes[size],
        disabled && "cursor-not-allowed opacity-50", className,
      )}
      aria-disabled={disabled || props["aria-disabled"]}
      tabIndex={disabled ? -1 : tabIndex}
      onClick={(event) => {
        if (disabled) { event.preventDefault(); return; }
        onClick?.(event);
      }}
      onAuxClick={(event) => {
        if (disabled) { event.preventDefault(); return; }
        onAuxClick?.(event);
      }}
      onNavigate={(event) => {
        if (disabled) { event.preventDefault(); return; }
        onNavigate?.(event);
      }} />
  ),
);

LinkButton.displayName = "LinkButton";
