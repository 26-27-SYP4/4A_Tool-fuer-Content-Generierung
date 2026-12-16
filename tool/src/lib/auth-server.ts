import { NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

type AuthSuccess = {
  user: User;
  supabase: SupabaseClient;
  errorResponse: null;
};

type AuthFailure = {
  user: null;
  supabase: null;
  errorResponse: NextResponse;
};

export type AuthResult = AuthSuccess | AuthFailure;

/**
 * Prueft serverseitig den Bearer-Token aus dem Authorization-Header gegen Supabase Auth
 * und gibt einen mit diesem User-JWT authentifizierten Supabase-Client zurueck,
 * damit RLS-Policies (to authenticated) sauber greifen.
 */
export async function requireAuth(req: Request): Promise<AuthResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      user: null,
      supabase: null,
      errorResponse: NextResponse.json(
        { error: "Supabase-Umgebungsvariablen sind serverseitig nicht konfiguriert." },
        { status: 500 }
      ),
    };
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = match?.[1]?.trim();

  if (!accessToken) {
    return {
      user: null,
      supabase: null,
      errorResponse: NextResponse.json(
        { error: "Nicht autorisiert. Bitte zuerst im Tool einloggen." },
        { status: 401 }
      ),
    };
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error || !data.user) {
    return {
      user: null,
      supabase: null,
      errorResponse: NextResponse.json(
        { error: "Sitzung ungültig oder abgelaufen. Bitte erneut einloggen." },
        { status: 401 }
      ),
    };
  }

  return {
    user: data.user,
    supabase,
    errorResponse: null,
  };
}
