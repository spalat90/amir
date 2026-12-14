"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { type PollState, pollOrdersNow } from "../poll-orders/action";

export function PollButton() {
  const [state, action, pending] = useActionState<PollState>(pollOrdersNow, {});
  return (
    <form action={action} className="cluster">
      <Button type="submit" pending={pending}>
        {pending ? "Buscando ventas…" : "Buscar ventas ahora"}
      </Button>
      <span className="muted small" role="status">
        {state.message}
      </span>
    </form>
  );
}
