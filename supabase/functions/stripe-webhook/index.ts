// stripe-webhook — Stripe calls this when a website subscription changes.
// It turns profiles.stripe_active on or off; the database then sets access_status
// (see supabase/002-payment-sources.sql). Keys come from Supabase secrets (Deno.env).
//
// Stripe dashboard → Developers → Webhooks → this endpoint must send these events:
//   checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
//
// 2026-12-15: replaces the original version, which only handled checkout.session.completed,
// so people who cancelled kept access forever.
import Stripe from "https://esm.sh/stripe@14?target=denonext";
import { createClient } from "npm:@supabase/supabase-js@2";

export type Db = {
  activateUser(userId: string, customerId: string | null): Promise<string | null>;
  setByCustomer(customerId: string, active: boolean): Promise<string | null>;
};

// Subscription states that still give access. "past_due" = card failed but Stripe is retrying.
const ACTIVE_STATES = new Set(["active", "trialing", "past_due"]);

export async function handleEvent(event: { type: string; data: { object: any } }, db: Db): Promise<Response> {
  const obj = event.data.object;
  let err: string | null = null;

  if (event.type === "checkout.session.completed") {
    const userId = obj.metadata?.user_id;
    if (!userId) return new Response("ignored (no user_id)", { status: 200 });
    err = await db.activateUser(userId, typeof obj.customer === "string" ? obj.customer : null);
  } else if (event.type === "customer.subscription.updated") {
    err = await db.setByCustomer(obj.customer, ACTIVE_STATES.has(obj.status));
  } else if (event.type === "customer.subscription.deleted") {
    err = await db.setByCustomer(obj.customer, false);
  } else {
    return new Response("ignored", { status: 200 });
  }
  // A 500 makes Stripe retry later instead of losing the update.
  return err ? new Response("database error: " + err, { status: 500 }) : new Response("ok", { status: 200 });
}

if (import.meta.main) {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { apiVersion: "2023-10-16" });
  const cryptoProvider = Stripe.createSubtleCryptoProvider();
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const db: Db = {
    async activateUser(userId, customerId) {
      // upsert = update the row, or create it if this (older) account has no profile row yet.
      const row: Record<string, unknown> = { id: userId, stripe_active: true };
      if (customerId) row.stripe_customer_id = customerId;
      const { error } = await supabase.from("profiles").upsert(row, { onConflict: "id" });
      return error ? error.message : null;
    },
    async setByCustomer(customerId, active) {
      const { error } = await supabase.from("profiles").update({ stripe_active: active }).eq("stripe_customer_id", customerId);
      return error ? error.message : null;
    },
  };

  Deno.serve(async (req) => {
    let event;
    try {
      // Check the message really came from Stripe (signature), exactly as before.
      event = await stripe.webhooks.constructEventAsync(
        await req.text(), req.headers.get("stripe-signature")!,
        Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, cryptoProvider,
      );
    } catch (err) {
      return new Response(`Webhook Error: ${(err as Error).message}`, { status: 400 });
    }
    return handleEvent(event, db);
  });
}
