"use client";

import { useEffect, useState } from "react";
import { afterSignIn, allCards } from "@/lib/store";

// Create an account or sign in. Used on the sign-in page and in the pop-up when starting a plan.
export default function AuthForm({
  title,
  subtitle,
  submitLabel,
  onDone,
}: {
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  onDone: () => void | Promise<void>;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localCount, setLocalCount] = useState(0);

  useEffect(() => {
    allCards().then((c) => setLocalCount(c.length));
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
      await onDone();
    } catch {
      setError("Something went wrong. Try again.");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="logo-mark big-mark" aria-hidden />
      <h2 style={{ textAlign: "center", fontSize: 28 }}>{title ?? (mode === "signup" ? "Create your account" : "Welcome back")}</h2>
      <p className="muted" style={{ textAlign: "center", marginTop: 6 }}>
        {subtitle ?? (mode === "signup" ? "Your cards, saved to every device." : "Sign in to see your cards on this device.")}
      </p>
      <form onSubmit={submit} style={{ marginTop: 18 }}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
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
        <button className="btn" type="submit" disabled={busy} style={{ width: "100%", marginTop: 18 }}>
          {busy ? "One sec…" : submitLabel ?? (mode === "signup" ? "Create account" : "Sign in")}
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
    </>
  );
}
