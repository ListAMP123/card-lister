// Starts a Stripe Checkout session for a monthly membership.
// Needs STRIPE_SECRET_KEY set in Vercel (use the FlipSlab account's test key until launch).
// Optional: STRIPE_PRICE_STARTER / STRIPE_PRICE_PRO to use prices made in the Stripe dashboard
// instead of the built-in amounts below.

const PLANS: Record<string, { name: string; cents: number; priceEnv: string }> = {
  starter: { name: "FlipSlab Starter", cents: 900, priceEnv: "STRIPE_PRICE_STARTER" },
  pro: { name: "FlipSlab Pro", cents: 2000, priceEnv: "STRIPE_PRICE_PRO" },
};

import { currentUserId } from "@/lib/auth";
import { subFor } from "@/lib/billing";
import { hasDb, ready, sql } from "@/lib/db";

export async function POST(req: Request) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    return Response.json({ error: "Payments aren't set up yet." }, { status: 500 });
  }

  const { plan } = await req.json().catch(() => ({ plan: null }));
  const chosen = PLANS[plan as string];
  if (!chosen) {
    return Response.json({ error: "Unknown plan" }, { status: 400 });
  }

  // With accounts on, a membership belongs to a signed-in seller.
  let uid: string | null = null;
  let email: string | null = null;
  let customer: string | null = null;
  if (hasDb()) {
    uid = await currentUserId();
    if (!uid) return Response.json({ error: "Create a free account first.", needsLogin: true }, { status: 401 });
    await ready();
    const [u] = await sql()`SELECT email FROM fs_users WHERE id = ${uid}`;
    email = u?.email ?? null;
    const sub = await subFor(uid);
    customer = sub?.customer_id ?? null;
    // Already subscribed: switch plans in the billing portal so nobody gets billed twice.
    if (sub?.status && ["trialing", "active", "past_due"].includes(sub.status)) {
      return Response.json(
        { error: sub.plan === plan ? "You're already on this plan." : "Switch plans from Manage billing.", manage: true },
        { status: 409 },
      );
    }
  }

  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const form = new URLSearchParams({
    mode: "subscription",
    success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing`,
    "line_items[0][quantity]": "1",
    allow_promotion_codes: "true",
    // 7-day free trial; cancel before it ends and you're never charged.
    "subscription_data[trial_period_days]": process.env.TRIAL_DAYS ?? "7",
    "subscription_data[metadata][plan]": plan,
  });
  if (uid) form.set("client_reference_id", uid);
  // Returning customers keep their billing history; their trial was already used.
  if (customer) {
    form.set("customer", customer);
    form.delete("subscription_data[trial_period_days]");
  } else if (email) form.set("customer_email", email);

  const priceId = process.env[chosen.priceEnv];
  if (priceId) {
    form.set("line_items[0][price]", priceId);
  } else {
    form.set("line_items[0][price_data][currency]", "usd");
    form.set("line_items[0][price_data][unit_amount]", String(chosen.cents));
    form.set("line_items[0][price_data][recurring][interval]", "month");
    form.set("line_items[0][price_data][product_data][name]", chosen.name);
    // Stripe requires a tax code for subscriptions; this one is "Software as a service".
    form.set("line_items[0][price_data][product_data][tax_code]", process.env.STRIPE_TAX_CODE ?? "txcd_10103000");
  }

  const res = await fetch(`${process.env.STRIPE_API_BASE ?? "https://api.stripe.com"}/v1/checkout/sessions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const data = await res.json();
  if (!res.ok) {
    return Response.json({ error: data?.error?.message ?? "Stripe error" }, { status: 502 });
  }
  return Response.json({ url: data.url });
}
