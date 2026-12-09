"use client";

import { useState } from "react";

const PLANS = [
  {
    id: "starter",
    name: "Starter",
    price: 9,
    blurb: "For casual sellers clearing out a binder.",
    perks: ["Up to 100 cards a month", "Card reading from photos", "Price checks", "eBay export"],
  },
  {
    id: "pro",
    name: "Pro",
    price: 20,
    blurb: "For people flipping cards every week.",
    perks: ["Unlimited cards", "Card reading from photos", "Price checks", "eBay export", "Priority support"],
    featured: true,
  },
];

export default function Pricing() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subscribe(plan: string) {
    setBusy(plan);
    setError(null);
    try {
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
      setError(data.error ?? "Checkout isn't available right now.");
    } catch {
      setError("Checkout isn't available right now.");
    }
    setBusy(null);
  }

  return (
    <main className="page">
      <div className="section-head">
        <h2>
          Pick your <span className="grad-text">plan</span>
        </h2>
        <p>Try any plan free for 7 days. Cancel before the trial ends and you won&apos;t be charged.</p>
      </div>
      <div className="plans">
        {PLANS.map((p) => (
          <div key={p.id} className={`panel plan${p.featured ? " featured" : ""}`}>
            {p.featured && <span className="badge">Most popular</span>}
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
              {busy === p.id ? "Opening checkout…" : "Start 7-day free trial"}
            </button>
          </div>
        ))}
      </div>
      {error && (
        <p className="bad" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}
    </main>
  );
}
