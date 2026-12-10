"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BillingInfo } from "@/lib/billing-client";

export default function Success() {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get("session_id");
    fetch("/api/billing/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId }),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        setBilling(data);
        setState("done");
      })
      .catch((e) => {
        setError(e?.message || "We couldn't confirm your membership yet.");
        setState("error");
      });
  }, []);

  const trialDays = billing?.trialEnd ? Math.max(0, Math.round((billing.trialEnd * 1000 - Date.now()) / 86400000)) : null;

  return (
    <main className="page auth-page">
      <div className="panel auth-card" style={{ textAlign: "center" }}>
        <div className="logo-mark big-mark" aria-hidden />
        {state === "working" && (
          <>
            <h2>Setting up your plan…</h2>
            <p className="muted" style={{ marginTop: 8 }}>
              This only takes a second.
            </p>
          </>
        )}
        {state === "done" && (
          <>
            <h2>
              You&apos;re on <span className="grad-text">{billing?.planName ?? "your plan"}</span>
            </h2>
            <p className="muted" style={{ margin: "10px 0 24px" }}>
              {trialDays != null && billing?.status === "trialing"
                ? `Your free trial runs for ${trialDays} more day${trialDays === 1 ? "" : "s"}. Cancel anytime before then and you won't be charged.`
                : "Your membership is active. Time to get those cards listed."}
            </p>
            <Link href="/lister" className="btn">
              Start scanning
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <h2>Almost there</h2>
            <p className="muted" style={{ margin: "10px 0 24px" }}>
              {error} If you just paid, refresh this page in a moment. You can also check your plan on your account page.
            </p>
            <Link href="/account" className="btn">
              Go to my account
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
