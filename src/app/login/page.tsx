import { DemoHinweis } from "@/components/demo-hinweis";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">Portfolio-Demo</p>
        <DemoHinweis />
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Anmelden
        </h1>
      </header>
      <p className="text-sm leading-6 text-muted-foreground">
        Melde dich mit der E-Mail-Adresse deiner Firma an. Es werden keine
        Nachrichten automatisch verschickt.
      </p>
      <LoginForm />
    </main>
  );
}
