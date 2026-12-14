import Link from "next/link";
import type { ReactNode } from "react";

/** The page title, an optional lead and back link, and the page's actions on the right. */
export function PageHeader({ title, lead, back, actions }: { title: string; lead?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {back && (
          <Link href={back.href} className="back-link">
            {back.label}
          </Link>
        )}
        <h1 className="page-title">{title}</h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {actions && <div className="cluster">{actions}</div>}
    </header>
  );
}
