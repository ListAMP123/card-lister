// Memberships: which plan a seller is on, and how many card scans they have left.
// Stripe is the source of truth. We store a copy and refresh it from Stripe every so often,
// so no webhook setup is needed.
import { cookies } from "next/headers";
import { createHash, createHmac } from "node:crypto";
import { currentUserId } from "./auth";
import { hasDb, ready, sql } from "./db";

export type PlanId = "free" | "starter" | "pro";

export const PLANS: Record<PlanId, { name: string; scans: number }> = {
  free: { name: "Free", scans: 10 },
  starter: { name: "Starter", scans: 100 },
  pro: { name: "Pro", scans: Infinity },
};
export const GUEST_SCANS = 5;

const ACTIVE = new Set(["trialing", "active", "past_due"]);
const REFRESH_MS = 60 * 60 * 1000;

export function stripeKey() {
  return process.env.STRIPE_SECRET_KEY ?? null;
}

export async function stripe(path: string, init: { method?: string; form?: URLSearchParams } = {}) {
  const key = stripeKey();
  if (!key) throw new Error("Payments aren't set up yet.");
  const res = await fetch(`${process.env.STRIPE_API_BASE ?? "https://api.stripe.com"}/v1/${path}`, {
    method: init.method ?? (init.form ? "POST" : "GET"),
    headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" },
    body: init.form,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? "Stripe error");
  return json;
}

const monthKey = () => new Date().toISOString().slice(0, 7);

type SubRow = {
  customer_id: string | null;
  subscription_id: string | null;
  plan: string | null;
  status: string | null;
  period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  checked_at: Date;
};

type StripeSub = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  trial_end: number | null;
  current_period_end?: number;
  metadata?: { plan?: string };
  items?: { data?: { current_period_end?: number; price?: { lookup_key?: string | null } }[] };
};

/* ---------- Plan catalog in Stripe ----------
   Starter and Pro are real Stripe products with monthly prices, found by lookup key and created
   on first use. Having them as products lets the billing portal offer "Switch plan". */
const CATALOG: Record<"starter" | "pro", { name: string; cents: number; lookup: string }> = {
  starter: { name: "FlipSlab Starter", cents: 900, lookup: "flipslab_starter_monthly" },
  pro: { name: "FlipSlab Pro", cents: 2000, lookup: "flipslab_pro_monthly" },
};
const cat = globalThis as unknown as { __fsCatalog?: Promise<Record<"starter" | "pro", { price: string; product: string }>> };

export function planPrices() {
  if (!cat.__fsCatalog) {
    cat.__fsCatalog = (async () => {
      const q = new URLSearchParams({ active: "true", limit: "10" });
      for (const c of Object.values(CATALOG)) q.append("lookup_keys[]", c.lookup);
      const found = (await stripe(`prices?${q}`)).data as { id: string; product: string; lookup_key: string }[];
      const out = {} as Record<"starter" | "pro", { price: string; product: string }>;
      for (const [id, c] of Object.entries(CATALOG) as ["starter" | "pro", (typeof CATALOG)["starter"]][]) {
        const hit = found.find((p) => p.lookup_key === c.lookup);
        if (hit) {
          out[id] = { price: hit.id, product: hit.product };
          continue;
        }
        const product = await stripe("products", {
          form: new URLSearchParams({ name: c.name, tax_code: process.env.STRIPE_TAX_CODE ?? "txcd_10103000" }),
        });
        const price = await stripe("prices", {
          form: new URLSearchParams({
            product: product.id,
            currency: "usd",
            unit_amount: String(c.cents),
            "recurring[interval]": "month",
            lookup_key: c.lookup,
          }),
        });
        out[id] = { price: price.id, product: product.id };
      }
      return out;
    })().catch((e) => {
      cat.__fsCatalog = undefined;
      throw e;
    });
  }
  return cat.__fsCatalog;
}

// Turns on "Switch plan" in Stripe's billing page, between Starter and Pro.
const portalReady = globalThis as unknown as { __fsPortal?: Promise<void> };
export function ensurePortalPlans() {
  if (!portalReady.__fsPortal) {
    portalReady.__fsPortal = (async () => {
      const plans = await planPrices();
      const cfgs = (await stripe("billing_portal/configurations?is_default=true&limit=1")).data as {
        id: string;
        features?: { subscription_update?: { enabled?: boolean; products?: { product: string }[] } };
      }[];
      const form = new URLSearchParams({
        "features[subscription_update][enabled]": "true",
        "features[subscription_update][default_allowed_updates][0]": "price",
        "features[subscription_update][proration_behavior]": "create_prorations",
        "features[subscription_update][products][0][product]": plans.starter.product,
        "features[subscription_update][products][0][prices][0]": plans.starter.price,
        "features[subscription_update][products][1][product]": plans.pro.product,
        "features[subscription_update][products][1][prices][0]": plans.pro.price,
        "features[subscription_cancel][enabled]": "true",
        "features[subscription_cancel][mode]": "at_period_end",
        "features[payment_method_update][enabled]": "true",
        "features[invoice_history][enabled]": "true",
      });
      const cfg = cfgs[0];
      const have = cfg?.features?.subscription_update;
      const ok =
        have?.enabled &&
        [plans.starter.product, plans.pro.product].every((p) => have.products?.some((x) => x.product === p));
      if (ok) return;
      if (cfg) await stripe(`billing_portal/configurations/${cfg.id}`, { form });
      else {
        form.set("business_profile[headline]", "Manage your FlipSlab plan");
        await stripe("billing_portal/configurations", { form });
      }
    })().catch((e) => {
      portalReady.__fsPortal = undefined;
      throw e;
    });
  }
  return portalReady.__fsPortal;
}

async function saveSub(uid: string, sub: StripeSub) {
  // The price on the subscription says which plan it is (it changes when someone switches plans).
  const lookup = sub.items?.data?.[0]?.price?.lookup_key ?? "";
  const plan = lookup === CATALOG.pro.lookup ? "pro" : lookup === CATALOG.starter.lookup ? "starter" : sub.metadata?.plan === "pro" ? "pro" : "starter";
  const periodEnd = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end ?? null;
  await sql()`
    INSERT INTO fs_subs (user_id, customer_id, subscription_id, plan, status, period_end, trial_end, cancel_at_period_end, checked_at)
    VALUES (${uid}, ${sub.customer}, ${sub.id}, ${plan}, ${sub.status}, ${periodEnd}, ${sub.trial_end}, ${sub.cancel_at_period_end}, now())
    ON CONFLICT (user_id) DO UPDATE SET
      customer_id = EXCLUDED.customer_id, subscription_id = EXCLUDED.subscription_id, plan = EXCLUDED.plan,
      status = EXCLUDED.status, period_end = EXCLUDED.period_end, trial_end = EXCLUDED.trial_end,
      cancel_at_period_end = EXCLUDED.cancel_at_period_end, checked_at = now()`;
}

// Called when a seller comes back from Stripe Checkout.
export async function recordCheckout(uid: string, sessionId: string) {
  const session = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`);
  if (session.client_reference_id !== uid) throw new Error("This checkout belongs to a different account.");
  if (session.subscription && typeof session.subscription === "object") await saveSub(uid, session.subscription);
}

export type Billing = {
  enabled: boolean;
  signedIn: boolean;
  plan: PlanId;
  planName: string;
  status: string | null;
  trialEnd: number | null;
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  used: number;
  limit: number | null; // null = unlimited
  hasCustomer: boolean;
};

export async function subFor(uid: string, force = false): Promise<SubRow | null> {
  await ready();
  const [row] = (await sql()`SELECT * FROM fs_subs WHERE user_id = ${uid}`) as unknown as SubRow[];
  if (!row) return null;
  // Refresh from Stripe now and then so cancellations, renewals and failed payments show up.
  if (row.subscription_id && stripeKey() && (force || Date.now() - new Date(row.checked_at).getTime() > REFRESH_MS)) {
    try {
      await saveSub(uid, await stripe(`subscriptions/${row.subscription_id}`));
      const [fresh] = (await sql()`SELECT * FROM fs_subs WHERE user_id = ${uid}`) as unknown as SubRow[];
      return fresh ?? row;
    } catch {
      return row;
    }
  }
  return row;
}

function planOf(row: SubRow | null): PlanId {
  if (!row || !row.status || !ACTIVE.has(row.status)) return "free";
  return row.plan === "pro" ? "pro" : "starter";
}

/* Guests get a few scans, counted in a signed cookie. */
const GUEST_COOKIE = "fs_guest";
const guestSig = (n: number) =>
  createHmac("sha256", createHash("sha256").update(`guest:${process.env.DATABASE_URL ?? ""}`).digest())
    .update(String(n))
    .digest("base64url")
    .slice(0, 16);

async function guestUsed() {
  const raw = (await cookies()).get(GUEST_COOKIE)?.value ?? "";
  const [n, sig] = raw.split(".");
  const num = Number(n);
  return Number.isInteger(num) && num >= 0 && sig === guestSig(num) ? num : 0;
}

async function setGuestUsed(n: number) {
  (await cookies()).set(GUEST_COOKIE, `${n}.${guestSig(n)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function billingStatus(refresh = false): Promise<Billing> {
  const uid = await currentUserId();
  const base = { status: null, trialEnd: null, periodEnd: null, cancelAtPeriodEnd: false, hasCustomer: false };
  if (!hasDb()) return { ...base, enabled: false, signedIn: false, plan: "free", planName: "Free", used: 0, limit: null };
  if (!uid) {
    return { ...base, enabled: true, signedIn: false, plan: "free", planName: "Guest", used: await guestUsed(), limit: GUEST_SCANS };
  }
  const row = await subFor(uid, refresh);
  const plan = planOf(row);
  const [u] = await sql()`SELECT scans FROM fs_usage WHERE user_id = ${uid} AND month = ${monthKey()}`;
  const lim = PLANS[plan].scans;
  return {
    enabled: true,
    signedIn: true,
    plan,
    planName: PLANS[plan].name,
    status: row?.status ?? null,
    trialEnd: row?.trial_end ? Number(row.trial_end) : null,
    periodEnd: row?.period_end ? Number(row.period_end) : null,
    cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
    used: u?.scans ?? 0,
    limit: Number.isFinite(lim) ? lim : null,
    hasCustomer: Boolean(row?.customer_id),
  };
}

// Uses up one scan if the seller has one left. Returns a refund function in case the scan fails.
export async function useScan(): Promise<{ ok: true; refund: () => Promise<void> } | { ok: false; message: string; signedIn: boolean }> {
  if (!hasDb()) return { ok: true, refund: async () => {} };
  const uid = await currentUserId();
  if (!uid) {
    const used = await guestUsed();
    if (used >= GUEST_SCANS) {
      return { ok: false, signedIn: false, message: `You've used your ${GUEST_SCANS} free scans. Create a free account for 10 more every month.` };
    }
    await setGuestUsed(used + 1);
    return { ok: true, refund: async () => setGuestUsed(Math.max(0, used)) };
  }
  await ready();
  const plan = planOf(await subFor(uid));
  const lim = PLANS[plan].scans;
  const month = monthKey();
  const cap = Number.isFinite(lim) ? lim : 2_000_000_000;
  const rows = await sql()`
    INSERT INTO fs_usage (user_id, month, scans) VALUES (${uid}, ${month}, 1)
    ON CONFLICT (user_id, month) DO UPDATE SET scans = fs_usage.scans + 1
    WHERE fs_usage.scans < ${cap}
    RETURNING scans`;
  if (!rows.length) {
    const next = plan === "free" ? "Get Starter for 100 scans a month, or try Pro free for 7 days" : "Upgrade to Pro for unlimited scans";
    return { ok: false, signedIn: true, message: `You've used all ${lim} scans on ${PLANS[plan].name} this month. ${next}.` };
  }
  return {
    ok: true,
    refund: async () => {
      await sql()`UPDATE fs_usage SET scans = GREATEST(0, scans - 1) WHERE user_id = ${uid} AND month = ${month}`;
    },
  };
}
