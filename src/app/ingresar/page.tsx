import { Suspense } from "react";
import { SignInForm } from "@/contexts/access/features/sign-in/sign-in-form";
import { PageHeader } from "@/shared/ui/page-header";

export default function SignInPage({ searchParams }: PageProps<"/ingresar">) {
  return (
    <section className="narrow">
      <PageHeader title="Ingresar" lead="Con el email y la contraseña de tu cuenta." />
      <Suspense fallback={null}>
        <SignInWithReturn searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function SignInWithReturn({ searchParams }: Pick<PageProps<"/ingresar">, "searchParams">) {
  const { volver } = await searchParams;
  return <SignInForm volver={typeof volver === "string" ? volver : ""} />;
}
