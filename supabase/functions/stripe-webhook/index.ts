// Copied from the Supabase dashboard on 2026-12-14 (deployed version).
// Stripe calls this after a payment. It verifies the message really came from
// Stripe, then marks the user as paid. Keys come from Supabase secrets (Deno.env).
// KNOWN GAP: it only handles "checkout.session.completed". Cancellations and
// failed payments are ignored, so a user who cancels stays "paid".
import Stripe from "https://esm.sh/stripe@14?target=denonext";
import { createClient } from "npm:@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  apiVersion: "2023-10-16",
});
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

Deno.serve(async (req) => {
  try {
    const body = await req.text();
    const signature = req.headers.get("stripe-signature")!;

    const event = await stripe.webhooks.constructEventAsync(
  body,
  signature,
  Deno.env.get("STRIPE_WEBHOOK_SECRET")!,
  undefined,
  cryptoProvider
);

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      const userId = session.metadata?.user_id;

      if (userId) {
  await supabase
    .from("profiles")
    .update({ 
      access_status: "paid",
      stripe_customer_id: session.customer  // ADD THIS LINE
    })
    .eq("id", userId);
}
    }

    return new Response("ok", { status: 200 });
  } catch (err) {
    return new Response(`Webhook Error: ${err.message}`, { status: 400 });
  }
});
