import { currentUserId } from "@/lib/auth";
import { billingStatus, recordCheckout } from "@/lib/billing";
import { hasDb } from "@/lib/db";

// Called by the success page right after Stripe Checkout.
export async function POST(req: Request) {
  if (!hasDb()) return Response.json(await billingStatus());
  const uid = await currentUserId();
  if (!uid) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { sessionId } = await req.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) {
    return Response.json({ error: "Missing checkout session." }, { status: 400 });
  }
  try {
    await recordCheckout(uid, sessionId);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't confirm your membership." }, { status: 400 });
  }
  return Response.json(await billingStatus());
}
