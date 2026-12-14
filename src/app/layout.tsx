import type { Metadata } from "next";
import { Nunito_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { OwnerMenu } from "@/contexts/access/features/current-owner/owner-menu";
import { NavLinks } from "@/shared/ui/nav-links";
import "./globals.css";

// Nunito Sans for everything: the closest free match to Proxima Nova, the marketplace's own (licensed) face.
const nunito = Nunito_Sans({ variable: "--font-nunito", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "AMIR",
  description: "Tu stock de perfumes, frasco por frasco, sincronizado con Mercado Libre.",
};

const NAV = [
  { href: "/inventario", label: "Inventario", icon: "bottle" },
  { href: "/movimientos", label: "Movimientos", icon: "moves" },
  { href: "/integraciones", label: "Mercado Libre", icon: "tag" },
  { href: "/ajustes", label: "Ajustes", icon: "gear" },
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={nunito.variable}>
      <body>
        <div className="shell">
          <aside className="rail">
            <Link href="/inventario" className="wordmark">
              AMIR
            </Link>
            <Suspense fallback={null}>
              <OwnerMenu>
                <NavLinks items={NAV} />
              </OwnerMenu>
            </Suspense>
          </aside>
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
