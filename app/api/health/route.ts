import { NextResponse } from "next/server";
import { hasConfiguredSupabase, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * GET /api/health: uptime probe. 200 when the function and Supabase answer, 503 otherwise.
 * Public, cookie-free, never cached. It runs one real database query through the REST API (a one-row
 * select that RLS answers with an empty list for an anonymous caller), because Supabase pauses a Free
 * project after 7 days without database activity, and the Auth health endpoint alone did not count:
 * the project paused on 2026-12-05 with the old probe running daily. Hit daily by the Vercel cron
 * (vercel.json) and by the GitHub Actions keep-alive (.github/workflows/keepalive.yml).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  let db: "ok" | "error" | "unconfigured" = "unconfigured";
  let dbMs: number | null = null;

  if (hasConfiguredSupabase()) {
    const started = Date.now();
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/categories?select=id&limit=1`, {
        headers: { apikey: SUPABASE_KEY },
        cache: "no-store"
      });
      db = res.ok ? "ok" : "error";
    } catch {
      db = "error";
    }
    dbMs = Date.now() - started;
  }

  const ok = db !== "error";
  return NextResponse.json(
    {
      ok,
      db,
      db_ms: dbMs,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      time: new Date().toISOString()
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } }
  );
}
