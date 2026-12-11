"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AuthForm from "@/app/components/auth-form";
import { getAccount } from "@/lib/store";

export default function Login() {
  const [enabled, setEnabled] = useState(true);
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    getAccount().then((a) => {
      setEnabled(a.enabled);
      setSignedIn(a.user?.email ?? null);
    });
  }, []);

  return (
    <main className="page auth-page">
      <div className="panel auth-card">
        {!enabled ? (
          <p className="warn" style={{ textAlign: "center" }}>
            Accounts are coming soon. Your cards are saved on this device for now.
          </p>
        ) : signedIn ? (
          <div style={{ textAlign: "center" }}>
            <p>
              You&apos;re signed in as <b>{signedIn}</b>.
            </p>
            <Link href="/dashboard" className="btn" style={{ marginTop: 16 }}>
              Go to dashboard
            </Link>
          </div>
        ) : (
          <AuthForm
            onDone={() => {
              const next = new URLSearchParams(window.location.search).get("next");
              window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
            }}
          />
        )}
      </div>
    </main>
  );
}
