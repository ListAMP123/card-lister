import { currentUserId } from "@/lib/auth";
import { ensurePortalPlans, stripe, subFor } from "@/lib/billing";
import { hasDb } from "@/lib/db";

// Opens Stripe's billing page where sellers can switch plans, update their card, or cancel.
export async function POST(req: Request) {
  if (!hasDb()) return Response.json({ error: "Accounts aren't set up yet." }, { status: 503 });
  const uid = await currentUserId();
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const sub = await subFor(uid);
  if (!sub?.customer_id) return Response.json({ error: "You don't have a membership yet." }, { status: 400 });
  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  await ensurePortalPlans().catch(() => {}); // "Switch plan" is a bonus; the portal still opens without it
  try {
    const session = await stripe("billing_portal/sessions", {
      form: new URLSearchParams({ customer: sub.customer_id, return_url: `${origin}/account` }),
    });
    return Response.json({ url: session.url });
  } catch {
    return Response.json(
      { error: "Billing management isn't switched on yet. Turn on the customer portal in Stripe's settings." },
      { status: 502 },
    );
  }
}
