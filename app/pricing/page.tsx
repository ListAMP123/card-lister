"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AuthForm from "@/app/components/auth-form";
import { BillingInfo, getBilling, openBillingPortal } from "@/lib/billing-client";

const PLANS = [
  {
    id: "starter",
    name: "Starter",
    price: 9,
    blurb: "For casual sellers clearing out a binder.",
    perks: ["100 card scans a month", "Card reading from photos", "Price checks + history", "Post to eBay or export", "Inventory + profit tracker"],
  },
  {
    id: "pro",
    name: "Pro",
    price: 20,
    blurb: "For people flipping cards every week.",
    perks: ["Unlimited card scans", "Card reading from photos", "Price checks + history", "Post to eBay or export", "Inventory + profit tracker", "Priority support"],
    featured: true,
  },
];

type Billing = BillingInfo;

export default function Pricing() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [signupFor, setSignupFor] = useState<string | null>(null); // plan waiting on sign-up

  const autoStarted = useRef(false);
  useEffect(() => {
    getBilling().then((b) => {
      setBilling(b);
      // Coming back from sign-in with a plan picked: go straight to checkout.
      const want = new URLSearchParams(window.location.search).get("plan");
      if (b?.signedIn && b.plan === "free" && (want === "starter" || want === "pro") && !autoStarted.current) {
        autoStarted.current = true;
        subscribeRef.current?.(want);
      }
    });
  }, []);

  const subscribed = billing?.signedIn && billing.plan !== "free";
  const subscribeRef = useRef<((plan: string) => void) | null>(null);

  async function subscribe(plan: string, justSignedIn = false) {
    // Not signed in yet: sign up right here, then go straight to checkout.
    if (!justSignedIn && billing?.enabled && !billing.signedIn) {
      setSignupFor(plan);
      return;
    }
    setBusy(plan);
    setError(null);
    try {
      if (subscribed && !justSignedIn) {
        const err = await openBillingPortal();
        if (err) setError(err);
        setBusy(null);
        return;
      }
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.needsLogin) {
        setBusy(null);
        setSignupFor(plan);
        return;
      }
      setError(data.error ?? "Checkout isn't available right now.");
    } catch {
      setError("Checkout isn't available right now.");
    }
    setBusy(null);
  }

  subscribeRef.current = subscribe;

  return (
    <main className="page">
      <div className="section-head">
        <h2>
          Pick your <span className="grad-text">plan</span>
        </h2>
        <p>Pro comes with a 7-day free trial. Cancel before the trial ends and you won&apos;t be charged.</p>
      </div>
      <div className="plans">
        {PLANS.map((p) => {
          const current = billing?.signedIn && billing.plan === p.id;
          return (
            <div key={p.id} className={`panel plan${p.featured ? " featured" : ""}`}>
              {current ? (
                <span className="badge current">Your plan</span>
              ) : (
                p.featured && <span className="badge">Most popular</span>
              )}
              <h3>{p.name}</h3>
              <div className="price">
                ${p.price}
                <small>/month</small>
              </div>
              <p className="muted">{p.blurb}</p>
              <ul>
                {p.perks.map((perk) => (
                  <li key={perk}>{perk}</li>
                ))}
              </ul>
              <button className={`btn${p.featured ? "" : " ghost"}`} disabled={busy !== null} onClick={() => subscribe(p.id)}>
                {busy === p.id
                  ? "One sec…"
                  : current
                    ? "Manage billing"
                    : subscribed
                      ? `Switch to ${p.name}`
                      : p.id === "pro"
                        ? "Start 7-day free trial"
                        : `Get ${p.name}`}
              </button>
            </div>
          );
        })}
      </div>
      {signupFor && (
        <div className="modal-back" onClick={() => setSignupFor(null)}>
          <div className="modal panel auth-card" role="dialog" aria-modal="true" aria-label="Create your account" onClick={(e) => e.stopPropagation()}>
            <button className="x close" onClick={() => setSignupFor(null)} aria-label="Close">
              ×
            </button>
            <AuthForm
              title={signupFor === "pro" ? "Start your free Pro trial" : "Get Starter"}
              subtitle="First, your FlipSlab account. Then you'll go straight to checkout."
              submitLabel="Continue to checkout"
              onDone={async () => {
                const plan = signupFor;
                const b = await getBilling();
                setBilling(b);
                setSignupFor(null);
                // Already a member on that account: nothing to buy.
                if (b && b.plan !== "free") return setError(`You're already on ${b.planName}. Manage it from your account page.`);
                await subscribe(plan, true);
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <p className="bad" style={{ marginTop: 16, textAlign: "center" }}>
          {error}
        </p>
      )}
      {billing?.enabled && (
        <p className="muted" style={{ textAlign: "center", marginTop: 26 }}>
          Just trying it out? A free account gets 10 scans a month, no card needed.{" "}
          {!billing.signedIn && (
            <Link href="/login" style={{ textDecoration: "underline" }}>
              Create one
            </Link>
          )}
        </p>
      )}
    </main>
  );
}
