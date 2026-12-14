import { Button } from "@/shared/ui/button";
import { signOut } from "./action";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="secondary" size="sm">
        Salir
      </Button>
    </form>
  );
}
