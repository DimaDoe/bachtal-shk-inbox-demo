import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { inboxRedirectForSession } from "@/lib/auth/guard";
import { getPublicSupabaseConfig } from "@/lib/supabase/env";

function isInboxPath(pathname: string): boolean {
  return pathname === "/inbox" || pathname.startsWith("/inbox/");
}

export async function proxy(request: NextRequest) {
  if (!isInboxPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const config = getPublicSupabaseConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const redirectTo = inboxRedirectForSession(Boolean(data.user));
  if (redirectTo) {
    return NextResponse.redirect(new URL(redirectTo, request.url));
  }
  return response;
}

export const config = {
  matcher: ["/inbox/:path*"],
};
