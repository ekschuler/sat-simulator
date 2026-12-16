// delete-account — permanently deletes the logged-in user's account (Apple requires in-app deletion).
// Order: cancel any Stripe (website) subscription so they're never charged again → remove their
// RevenueCat record → delete their rows in every table → delete their login.
// An Apple subscription can only be cancelled by the user in iPhone Settings; the app tells them so.
//
// Supabase setup: "Verify JWT" stays ON. Uses existing secrets STRIPE_SECRET_KEY and
// REVENUECAT_SECRET_KEY (both optional: if missing, that step is skipped).
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Every table that stores a user's data, and the column that holds their id.
export const USER_TABLES: [string, string][] = [
  ["practice_sessions", "user_id"],
  ["test_sessions", "user_id"],
  ["test_results", "user_id"],
  ["profiles", "id"],          // last, so the paid status disappears only after everything else
];

export type Deps = {
  getUserId(authHeader: string): Promise<string | null>;
  getStripeCustomerId(userId: string): Promise<string | null>;
  cancelStripeSubscriptions(customerId: string): Promise<number>;   // returns how many were cancelled
  deleteRevenueCatSubscriber(userId: string): Promise<void>;
  deleteRows(table: string, column: string, userId: string): Promise<string | null>;
  deleteLogin(userId: string): Promise<string | null>;
};

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const userId = await deps.getUserId(req.headers.get("Authorization") ?? "");
  if (!userId) return json({ error: "Unauthorized" }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty body */ }
  if (body?.confirm !== "DELETE") return json({ error: "Missing confirmation" }, 400);

  const notes: string[] = [];

  // 1. Website (Stripe) subscription: cancel it so they're never charged again. If this fails,
  //    stop before deleting anything, so the person can try again (or contact support).
  try {
    const customerId = await deps.getStripeCustomerId(userId);
    if (customerId) notes.push(`cancelled ${await deps.cancelStripeSubscriptions(customerId)} Stripe subscription(s)`);
  } catch (e) {
    return json({ error: "Couldn't cancel your website subscription, so nothing was deleted. Please try again. (" + (e as Error).message + ")" }, 502);
  }

  // 2. RevenueCat record (privacy). Not critical — the account is still deleted if this fails.
  try { await deps.deleteRevenueCatSubscriber(userId); notes.push("RevenueCat record removed"); }
  catch (e) { notes.push("RevenueCat record not removed: " + (e as Error).message); }

  // 3. Their data in every table.
  for (const [table, column] of USER_TABLES) {
    const err = await deps.deleteRows(table, column, userId);
    if (err) return json({ error: `Couldn't delete ${table}: ${err}. Please try again.` }, 500);
  }

  // 4. Their login.
  const err = await deps.deleteLogin(userId);
  if (err) return json({ error: "Couldn't delete your login: " + err + ". Please try again." }, 500);

  return json({ deleted: true, notes });
}

if (import.meta.main) {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const rcKey = Deno.env.get("REVENUECAT_SECRET_KEY");

  const deps: Deps = {
    async getUserId(authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (!token) return null;
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async getStripeCustomerId(userId) {
      const { data } = await admin.from("profiles").select("stripe_customer_id").eq("id", userId).maybeSingle();
      return data?.stripe_customer_id ?? null;
    },
    async cancelStripeSubscriptions(customerId) {
      if (!stripeKey) return 0;
      const headers = { Authorization: "Bearer " + stripeKey };
      const list = await fetch(`https://api.stripe.com/v1/subscriptions?customer=${encodeURIComponent(customerId)}&status=all&limit=100`, { headers });
      if (!list.ok) throw new Error("Stripe answered " + list.status);
      const subs = (await list.json()).data ?? [];
      let n = 0;
      for (const s of subs) {
        if (["canceled", "incomplete_expired"].includes(s.status)) continue;
        const r = await fetch(`https://api.stripe.com/v1/subscriptions/${s.id}`, { method: "DELETE", headers });
        if (!r.ok) throw new Error("Stripe cancel answered " + r.status);
        n++;
      }
      return n;
    },
    async deleteRevenueCatSubscriber(userId) {
      if (!rcKey) throw new Error("no RevenueCat key");
      const r = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(userId),
        { method: "DELETE", headers: { Authorization: "Bearer " + rcKey } });
      if (!r.ok && r.status !== 404) throw new Error("RevenueCat answered " + r.status);
    },
    async deleteRows(table, column, userId) {
      const { error } = await admin.from(table).delete().eq(column, userId);
      return error ? error.message : null;
    },
    async deleteLogin(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return error ? error.message : null;
    },
  };
  Deno.serve((req) => handle(req, deps));
}
