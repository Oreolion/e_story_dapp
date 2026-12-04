import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/app/utils/supabase/supabaseServer";
import { safeDestination } from "@/lib/auth/navigation";

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (!code) {
    // PKCE flow always provides a code param. Missing code means the user
    // navigated here directly or an upstream error occurred — redirect home.
    return NextResponse.redirect(origin);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(`${origin}/?auth_error=exchange_failed`);
    }

    // Validate redirect destination if provided
    if (next && safeDestination(next)) {
      return NextResponse.redirect(`${origin}${next}`);
    }

    return NextResponse.redirect(`${origin}/home`);
  } catch (err) {
    console.error("[AUTH CALLBACK] Unexpected error:", err);
    return NextResponse.redirect(`${origin}/?auth_error=true`);
  }
}
