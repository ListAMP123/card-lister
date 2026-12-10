"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Account, ACCOUNT_EVENT, getAccount } from "@/lib/store";

// Nudges guests to create an account so their cards follow them to every device.
export default function SyncBanner() {
  const [acct, setAcct] = useState<Account | null>(null);
  useEffect(() => {
    const load = () => getAccount().then(setAcct);
    load();
    window.addEventListener(ACCOUNT_EVENT, load);
    return () => window.removeEventListener(ACCOUNT_EVENT, load);
  }, []);
  if (!acct?.enabled || acct.user) return null;
  return (
    <div className="panel notice sync-banner">
      <span>
        <b>Your cards are only on this device.</b> <span className="muted">Create a free account to see them everywhere.</span>
      </span>
      <Link href="/login" className="btn small">
        Save my cards
      </Link>
    </div>
  );
}
