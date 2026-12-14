"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavIcon = "bottle" | "moves" | "tag" | "gear";

/** Line icons for the phone tab bar; drawn with currentColor so they follow the tokens. */
const ICONS: Record<NavIcon, ReactNode> = {
  bottle: <path d="M10 2h4v3h-4zM8.5 5h7v2h-7zM6.5 8h11a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1zM9 13h6v4H9z" />,
  moves: <path d="M7 4v14M3.5 14.5 7 18l3.5-3.5M17 20V6M13.5 9.5 17 6l3.5 3.5" />,
  tag: <path d="M3 12.6V4.5A1.5 1.5 0 0 1 4.5 3h8.1a1.5 1.5 0 0 1 1 .44l7 7a1.5 1.5 0 0 1 0 2.12l-8 8a1.5 1.5 0 0 1-2.12 0l-7-7A1.5 1.5 0 0 1 3 12.6zM8 7.5h.01" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
    </>
  ),
};

/**
 * The sections, with the current one marked (aria-current). On desktop a list in the rail; on
 * phones a tab bar fixed at the bottom, icon over label.
 */
export function NavLinks({ items }: { items: readonly { href: string; label: string; icon: NavIcon }[] }) {
  const pathname = usePathname();
  return (
    <nav className="rail-nav" aria-label="Secciones">
      {items.map((item) => {
        const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined}>
            <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {ICONS[item.icon]}
            </svg>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
