import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Google sends the user back here with a one-time code, which we swap for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // An invite link the person opened before signing in.
      const next = decodeURIComponent(request.cookies.get("next")?.value ?? "");
      // Otherwise the person's own home, with all their communities.
      const target = /^\/join\/[a-z0-9]+$/.test(next) ? next : "/";
      const response = NextResponse.redirect(`${origin}${target}`);
      response.cookies.delete("next");
      return response;
    }
  }
  return NextResponse.redirect(`${origin}/login?error=auth`);
}
