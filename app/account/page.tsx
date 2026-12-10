"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BillingInfo, getBilling, openBillingPortal } from "@/lib/billing-client";
import { getAccount, signOut } from "@/lib/store";

const fmtDate = (s: number | null) =>
  s ? new Date(s * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : null;

export default function AccountPage() {
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getBilling(true), getAccount()]).then(([b, a]) => {
      setBilling(b);
      setEmail(a.user?.email ?? null);
      setLoaded(true);
    });
  }, []);

  if (!loaded) {
    return (
      <main className="page">
        <h2>Account</h2>
        <div className="panel skeleton-tile" style={{ marginTop: 20, minHeight: 200 }} />
      </main>
    );
  }

  if (!email) {
    return (
      <main className="page auth-page">
        <div className="panel auth-card" style={{ textAlign: "center" }}>
          <h2>Sign in to see your account</h2>
          <Link href="/login?next=/account" className="btn" style={{ marginTop: 20 }}>
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  const b = billing!;
  const pct = b.limit ? Math.min(100, Math.round((b.used / b.limit) * 100)) : 0;
  const trial = b.status === "trialing" ? fmtDate(b.trialEnd) : null;
  const renews = fmtDate(b.periodEnd);

  return (
    <main className="page" style={{ maxWidth: 760 }}>
      <h2>
        Your <span className="grad-text">account</span>
      </h2>
      <p className="muted">{email}</p>

      <div className="panel" style={{ marginTop: 22 }}>
        <div className="section-label" style={{ marginTop: 0 }}>
          <span>Plan</span>
          <span className={`pill ${b.plan === "free" ? "draft" : "sold"}`}>{b.planName}</span>
        </div>
        {b.plan === "free" ? (
          <p className="muted">You&apos;re on the free plan: 10 card scans a month.</p>
        ) : (
          <p className="muted">
            {trial
              ? `Free trial until ${trial}. You'll be charged after that unless you cancel.`
              : b.cancelAtPeriodEnd && renews
                ? `Cancelled. You keep ${b.planName} until ${renews}.`
                : b.status === "past_due"
                  ? "Your last payment didn't go through. Update your card to keep your plan."
                  : renews
                    ? `Renews on ${renews}.`
                    : "Active."}
          </p>
        )}

        <div className="section-label">
          <span>Scans this month</span>
          <span className="muted small">{b.limit == null ? `${b.used} used · unlimited` : `${b.used} of ${b.limit}`}</span>
        </div>
        {b.limit != null && (
          <div className="meter" role="progressbar" aria-valuenow={b.used} aria-valuemin={0} aria-valuemax={b.limit} aria-label="Scans used this month">
            <span style={{ width: `${pct}%` }} className={pct >= 90 ? "hot" : ""} />
          </div>
        )}

        <div className="detail-actions">
          {b.plan === "free" ? (
            <Link href="/pricing" className="btn small">
              Start a 7-day free trial
            </Link>
          ) : (
            <>
              <button
                className="btn small"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(await openBillingPortal());
                  setBusy(false);
                }}
              >
                {busy ? "Opening…" : "Manage billing"}
              </button>
              {b.plan === "starter" && (
                <Link href="/pricing" className="btn ghost small">
                  See Pro
                </Link>
              )}
            </>
          )}
        </div>
        {error && (
          <p className="bad small" style={{ marginTop: 10 }}>
            {error}
          </p>
        )}
        {b.plan !== "free" && (
          <p className="muted small" style={{ marginTop: 10 }}>
            Switch plans, update your card, see receipts or cancel from Manage billing.
          </p>
        )}
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <div className="section-label" style={{ marginTop: 0 }}>
          <span>Sign out</span>
        </div>
        <p className="muted">Your cards stay saved in your account.</p>
        <button
          className="btn ghost small"
          style={{ marginTop: 12 }}
          onClick={async () => {
            await signOut();
            window.location.href = "/";
          }}
        >
          Sign out of this device
        </button>
      </div>
    </main>
  );
}
