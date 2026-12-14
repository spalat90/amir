"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet";

const classes = (variant: Variant, size: "md" | "sm", extra?: string) =>
  ["btn", `btn-${variant}`, size === "sm" && "btn-sm", extra].filter(Boolean).join(" ");

/**
 * A button. Primary for the one main action of a view; secondary for the rest; quiet for inline
 * actions. `pending` blocks repeat submits with aria-disabled instead of `disabled`, so the button
 * keeps keyboard focus while its action runs (a disabled button drops focus to the page).
 */
export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  pending = false,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "sm"; pending?: boolean }) {
  const guarded = (event: MouseEvent<HTMLButtonElement>) => {
    if (pending) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  return <button type={type} className={classes(variant, size, className)} aria-disabled={pending || undefined} onClick={guarded} {...props} />;
}

/** A link that looks like a button. `external` for full-page navigations (OAuth) instead of the client router. */
export function ButtonLink({
  href,
  children,
  variant = "primary",
  size = "md",
  external = false,
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  size?: "md" | "sm";
  external?: boolean;
}) {
  if (external) {
    return (
      <a href={href} className={classes(variant, size)}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes(variant, size)}>
      {children}
    </Link>
  );
}
