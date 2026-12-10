"use client";

export type BillingInfo = {
  enabled: boolean;
  signedIn: boolean;
  plan: "free" | "starter" | "pro";
  planName: string;
  status: string | null;
  trialEnd: number | null;
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  used: number;
  limit: number | null;
  hasCustomer: boolean;
};

export async function getBilling(refresh = false): Promise<BillingInfo | null> {
  try {
    return await (await fetch(`/api/billing/status${refresh ? "?refresh=1" : ""}`, { cache: "no-store" })).json();
  } catch {
    return null;
  }
}

// Opens Stripe's billing page. Returns an error message if it couldn't.
export async function openBillingPortal(): Promise<string | null> {
  try {
    const res = await fetch("/api/billing/portal", { method: "POST" });
    const data = await res.json();
    if (data.url) {
      window.location.href = data.url;
      return null;
    }
    return data.error ?? "Billing isn't available right now.";
  } catch {
    return "Billing isn't available right now.";
  }
}
