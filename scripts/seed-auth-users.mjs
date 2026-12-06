/**
 * Legt die zwei Demo-Konten im gehosteten Supabase an.
 * Läuft nur mit URL, Service-Role und Demo-Passwörtern aus der Umgebung.
 * Tests und CI rufen dieses Skript nicht auf. Es enthält keine Schlüssel.
 */
import { createClient } from "@supabase/supabase-js";

const users = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    email: "buero@bachtal-shk.example",
    passwordEnv: "DEMO_BACHTAL_PASSWORD",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    email: "buero@lindenhof-haustechnik.example",
    passwordEnv: "DEMO_LINDENHOF_PASSWORD",
  },
];

function missing(value) {
  if (!value || value.trim() === "") return true;
  return value.includes("YOUR_");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (missing(url) || missing(serviceRole)) {
  console.error(
    "Abbruch: NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY müssen gesetzt sein. Platzhalter werden nicht verwendet.",
  );
  process.exit(1);
}

for (const user of users) {
  if (missing(process.env[user.passwordEnv])) {
    console.error(`Abbruch: ${user.passwordEnv} fehlt oder ist ein Platzhalter.`);
    process.exit(1);
  }
}

const supabase = createClient(url, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false },
});

for (const user of users) {
  const password = process.env[user.passwordEnv];
  const { error } = await supabase.auth.admin.createUser({
    id: user.id,
    email: user.email,
    password,
    email_confirm: true,
  });
  if (error) {
    console.error(`Demo-Konto ${user.email} konnte nicht angelegt werden.`);
    process.exit(1);
  }
  console.log(`Demo-Konto bereit: ${user.email}`);
}
