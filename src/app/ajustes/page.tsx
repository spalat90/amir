import { Suspense } from "react";
import { ConnectionCard } from "@/contexts/marketplace/features/connection-card/connection-card";
import { PageHeader } from "@/shared/ui/page-header";

export default function SettingsPage({ searchParams }: PageProps<"/ajustes">) {
  return (
    <>
      <PageHeader title="Ajustes" />
      <section className="narrow-wide">
        <h2 className="section-title">Mercado Libre</h2>
        <Suspense fallback={<p className="muted">Cargando…</p>}>
          <Connection searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}

async function Connection({ searchParams }: Pick<PageProps<"/ajustes">, "searchParams">) {
  const { error } = await searchParams;
  return <ConnectionCard error={typeof error === "string" ? error : null} />;
}
