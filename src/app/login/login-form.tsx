"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { validateLoginInput, type LoginFieldErrors } from "@/lib/auth/validate-login";
import { createClient } from "@/lib/supabase/client";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const errors = validateLoginInput(email, password);
    if (errors) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});

    if (!getPublicSupabaseConfig()) {
      setFormError(
        "Die Anmeldung ist noch nicht verbunden. Zugangsdaten gehören in .env.local auf diesem Rechner.",
      );
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setFormError("E-Mail oder Passwort ist nicht korrekt.");
        return;
      }
      router.push("/inbox");
      router.refresh();
    } catch {
      setFormError(
        "Die Anmeldung ist gerade nicht erreichbar. Bitte später erneut versuchen.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={onSubmit}>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="email">
          E-Mail
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          aria-invalid={fieldErrors.email ? true : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        {fieldErrors.email ? (
          <p className="text-sm text-destructive">{fieldErrors.email}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="password">
          Passwort
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          aria-invalid={fieldErrors.password ? true : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
        {fieldErrors.password ? (
          <p className="text-sm text-destructive">{fieldErrors.password}</p>
        ) : null}
      </div>
      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        Anmelden
      </Button>
    </form>
  );
}
