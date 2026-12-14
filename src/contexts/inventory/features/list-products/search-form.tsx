import Link from "next/link";
import { Button } from "@/shared/ui/button";

/** A GET form: the search and the archived view live in the URL. */
export function SearchForm({ search, archived }: { search: string; archived: boolean }) {
  return (
    <div className="cluster section-title">
      <form action="/inventario" className="cluster" role="search">
        {archived && <input type="hidden" name="archivados" value="1" />}
        <label htmlFor="q" className="visually-hidden">
          Buscar
        </label>
        <input id="q" className="input input-search" type="search" name="q" defaultValue={search} placeholder="Nombre o marca" />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>
      <span className="spacer" />
      <Link href={archived ? "/inventario" : "/inventario?archivados=1"} className="small">
        {archived ? "Ver activos" : "Ver archivados"}
      </Link>
    </div>
  );
}
