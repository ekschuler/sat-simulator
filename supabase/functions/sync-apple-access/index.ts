// sync-apple-access — the app calls this after a purchase or restore ("please re-check me now").
// It asks RevenueCat's servers (not the phone) whether the logged-in user has Full Access,
// and sets profiles.apple_active / apple_expires_at. The database then sets access_status
// (supabase/002-payment-sources.sql). Backs up revenuecat-webhook, which can miss purchases that
// were first recorded under an anonymous RevenueCat id.
//
// Supabase setup (dashboard → Edge Functions):
//   • "Verify JWT" stays ON (only logged-in users can call it; each user can only sync themselves).
//   • Secret REVENUECAT_SECRET_KEY = a RevenueCat *secret* API key (v1, starts with sk_). Never in this repo.
import { createClient } from "npm:@supabase/supabase-js@2";

const ENTITLEMENT = "full_access";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

export type Deps = {
  getUserId(authHeader: string): Promise<string | null>;                 // who is calling (from their login)
  fetchSubscriber(userId: string): Promise<any>;                          // RevenueCat GET /v1/subscribers/{id}
  setApple(userId: string, active: boolean, expiresAt: string | null): Promise<string | null>;
  now(): number;
};

// RevenueCat says the entitlement is active if it has no expiry (lifetime) or the expiry is in the future.
export function appleStatus(subscriber: any, nowMs: number) {
  const ent = subscriber?.entitlements?.[ENTITLEMENT];
  if (!ent) return { active: false, expiresAt: null as string | null };
  const expiresAt: string | null = ent.expires_date ?? null;
  const active = expiresAt === null || new Date(expiresAt).getTime() > nowMs;
  return { active, expiresAt };
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const userId = await deps.getUserId(req.headers.get("Authorization") ?? "");
  if (!userId) return json({ error: "Unauthorized" }, 401);

  let body: any;
  try { body = await deps.fetchSubscriber(userId); }
  catch (e) { return json({ error: "Could not reach RevenueCat: " + (e as Error).message }, 502); }

  const { active, expiresAt } = appleStatus(body?.subscriber, deps.now());
  const err = await deps.setApple(userId, active, expiresAt);
  if (err) return json({ error: "database error: " + err }, 500);
  return json({ apple_active: active, apple_expires_at: expiresAt });
}

if (import.meta.main) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const deps: Deps = {
    async getUserId(authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (!token) return null;
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async fetchSubscriber(userId) {
      const res = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(userId), {
        headers: { Authorization: "Bearer " + Deno.env.get("REVENUECAT_SECRET_KEY"), "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("RevenueCat answered " + res.status);
      return await res.json();
    },
    async setApple(userId, active, expiresAt) {
      const { error } = await admin.from("profiles")
        .upsert({ id: userId, apple_active: active, apple_expires_at: expiresAt }, { onConflict: "id" });
      return error ? error.message : null;
    },
    now: () => Date.now(),
  };
  Deno.serve((req) => handle(req, deps));
}
