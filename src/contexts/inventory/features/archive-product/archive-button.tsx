import { Button } from "@/shared/ui/button";
import { setArchived } from "./action";

export function ArchiveButton({ productId, archived }: { productId: string; archived: boolean }) {
  return (
    <form action={setArchived.bind(null, productId, !archived)}>
      <Button type="submit" variant="secondary">
        {archived ? "Restaurar" : "Archivar"}
      </Button>
    </form>
  );
}
