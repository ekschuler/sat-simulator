// revenuecat-webhook — RevenueCat calls this whenever an Apple subscription changes.
// It turns profiles.apple_active on or off; the database then sets access_status
// (see supabase/002-payment-sources.sql).
//
// Supabase setup (dashboard → Edge Functions):
//   • "Verify JWT" must be OFF for this function (RevenueCat doesn't send a Supabase login).
//   • Secret REVENUECAT_WEBHOOK_AUTH = the same password typed into RevenueCat's webhook
//     "Authorization header value". Only RevenueCat knows it, so nobody else can call this.
// The app logs users into RevenueCat with their Supabase user id, so app_user_id = profiles.id.
import { createClient } from "npm:@supabase/supabase-js@2";

const ENTITLEMENT = "full_access";
// Events that mean "this person has (or keeps) Full Access".
const GRANT = new Set([
  "INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE",
  "NON_RENEWING_PURCHASE", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT",
]);
// Access ends only when the paid period is over. CANCELLATION and BILLING_ISSUE do NOT
// end access by themselves — RevenueCat sends EXPIRATION when the period actually ends.
const REVOKE = new Set(["EXPIRATION"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Db = {
  setApple(userIds: string[], active: boolean, expiresAt: string | null): Promise<string | null>; // returns error text or null
};

const text = (body: string, status = 200) => new Response(body, { status });
const userIdsFrom = (...lists: unknown[]) =>
  [...new Set(lists.flat().filter((x): x is string => typeof x === "string" && UUID.test(x)))];

export async function handle(req: Request, db: Db, secret: string | undefined): Promise<Response> {
  if (req.method !== "POST") return text("method not allowed", 405);
  if (!secret || req.headers.get("Authorization") !== secret) return text("unauthorized", 401);

  let body: any;
  try { body = await req.json(); } catch { return text("bad json", 400); }
  const e = body?.event;
  if (!e?.type) return text("no event", 400);
  if (e.type === "TEST") return text("ok (test event received)");

  // Only care about our "full_access" entitlement.
  const ents: string[] = e.entitlement_ids ?? (e.entitlement_id ? [e.entitlement_id] : []);
  if (ents.length && !ents.includes(ENTITLEMENT)) return text("ignored (other entitlement)");

  const expiresAt = typeof e.expiration_at_ms === "number" ? new Date(e.expiration_at_ms).toISOString() : null;

  if (e.type === "TRANSFER") {
    // The purchase moved from one account to another (e.g. "Restore purchases" on a new login).
    const from = userIdsFrom(e.transferred_from ?? []);
    const to = userIdsFrom(e.transferred_to ?? []);
    const err = (from.length ? await db.setApple(from, false, null) : null) ??
                (to.length ? await db.setApple(to, true, expiresAt) : null);
    return err ? text("database error: " + err, 500) : text("ok (transfer)");
  }

  const users = userIdsFrom(e.app_user_id, e.original_app_user_id, e.aliases ?? []);
  if (!users.length) return text("ignored (no Supabase user id)");

  let err: string | null = null;
  if (GRANT.has(e.type)) err = await db.setApple(users, true, expiresAt);
  else if (REVOKE.has(e.type)) err = await db.setApple(users, false, expiresAt);
  else return text("ignored (" + e.type + ")");

  // A 500 makes RevenueCat retry later, so a brief database hiccup doesn't lose a purchase.
  return err ? text("database error: " + err, 500) : text("ok (" + e.type + ")");
}

if (import.meta.main) {
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const db: Db = {
    async setApple(userIds, active, expiresAt) {
      // upsert = update the row, or create it if this (older) account has no profile row yet.
      const rows = userIds.map((id) => ({ id, apple_active: active, apple_expires_at: expiresAt }));
      const { error } = await supabase.from("profiles").upsert(rows, { onConflict: "id" });
      return error ? error.message : null;
    },
  };
  Deno.serve((req) => handle(req, db, Deno.env.get("REVENUECAT_WEBHOOK_AUTH")));
}
