"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { afterSignIn, allCards, getAccount } from "@/lib/store";

export default function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localCount, setLocalCount] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    allCards().then((c) => setLocalCount(c.length));
    getAccount().then((a) => {
      setEnabled(a.enabled);
      setSignedIn(a.user?.email ?? null);
    });
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        setBusy(false);
        return;
      }
      await afterSignIn();
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
    } catch {
      setError("Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <main className="page auth-page">
      <div className="panel auth-card">
        <div className="logo-mark big-mark" aria-hidden />
        <h2 style={{ textAlign: "center", fontSize: 30 }}>{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
        <p className="muted" style={{ textAlign: "center", marginTop: 6 }}>
          {mode === "signup" ? "Your cards, saved to every device." : "Sign in to see your cards on this device."}
        </p>

        {!enabled && (
          <p className="warn" style={{ marginTop: 16, textAlign: "center" }}>
            Accounts are coming soon. Your cards are saved on this device for now.
          </p>
        )}

        {signedIn ? (
          <div style={{ textAlign: "center", marginTop: 20 }}>
            <p>
              You&apos;re signed in as <b>{signedIn}</b>.
            </p>
            <Link href="/dashboard" className="btn" style={{ marginTop: 16 }}>
              Go to dashboard
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} style={{ marginTop: 18 }}>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 8 : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === "signup" && <p className="muted small" style={{ marginTop: 6 }}>At least 8 characters.</p>}
            {mode === "signup" && localCount > 0 && (
              <p className="good small" style={{ marginTop: 10 }}>
                The {localCount} card{localCount === 1 ? "" : "s"} on this device will move into your new account.
              </p>
            )}
            {error && (
              <p className="bad" role="alert" style={{ marginTop: 12 }}>
                {error}
              </p>
            )}
            <button className="btn" type="submit" disabled={busy || !enabled} style={{ width: "100%", marginTop: 18 }}>
              {busy ? "One sec…" : mode === "signup" ? "Create account" : "Sign in"}
            </button>
            <p className="muted" style={{ textAlign: "center", marginTop: 16 }}>
              {mode === "signup" ? "Already have an account? " : "New to FlipSlab? "}
              <button
                type="button"
                className="linklike"
                onClick={() => {
                  setMode(mode === "signup" ? "signin" : "signup");
                  setError(null);
                }}
              >
                {mode === "signup" ? "Sign in" : "Create one"}
              </button>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
