import type { ReactNode } from "react";

export type BadgeTone = "ok" | "low" | "out" | "accent" | "neutral";

/** A short status word with a dot; the tone backs the word, it never replaces it. */
export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={tone === "neutral" ? "badge" : `badge badge-${tone}`}>{children}</span>;
}
