import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/next-path";

const PUBLIC_PATHS = ["/login", "/auth", "/privacy", "/terms", "/beta", "/providers", "/v", "/merchant/register"];
/** App files that must load without signing in: install manifest, offline page, Android app link. */
const PUBLIC_FILES = ["/manifest.webmanifest", "/sw.js", "/offline.html", "/.well-known/assetlinks.json"];

/** Refreshes the Supabase session on every request and sends signed-out visitors to /login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_FILES.includes(path) || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    // Keep an invite link so the person lands back on it after signing in.
    if (/^\/join\/[A-Za-z0-9]+$/.test(path)) url.searchParams.set("next", path.toLowerCase());
    // The merchant portal, opened from a member's QR code: come back to it with the code.
    const merchant = safeNext(path + request.nextUrl.search);
    if (path.startsWith("/merchant") && merchant) url.searchParams.set("next", merchant);
    return NextResponse.redirect(url);
  }

  return response;
}
