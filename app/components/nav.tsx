"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Account, ACCOUNT_EVENT, getAccount, signOut, syncDown } from "@/lib/store";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Inventory" },
  { href: "/pricing", label: "Pricing", hideSm: true },
];

export default function Nav() {
  const path = usePathname();
  const [acct, setAcct] = useState<Account | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => getAccount().then(setAcct);
    load();
    syncDown();
    const onFocus = () => syncDown();
    window.addEventListener(ACCOUNT_EVENT, load);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(ACCOUNT_EVENT, load);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menu]);

  const user = acct?.user;

  return (
    <nav className="nav">
      <Link href="/" className="logo">
        <span className="logo-mark" aria-hidden />
        <span className="logo-text">FlipSlab</span>
      </Link>
      <div className="nav-links">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`link${path === l.href ? " active" : ""}${l.hideSm ? " hide-sm" : ""}`}>
            {l.label}
          </Link>
        ))}
        {acct?.enabled && !user && (
          <Link href="/login" className={`link hide-sm${path === "/login" ? " active" : ""}`}>
            Sign in
          </Link>
        )}
        {user && (
          <div className="acct" ref={menuRef}>
            <button className="avatar" aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              {user.email[0]?.toUpperCase()}
            </button>
            {menu && (
              <div className="acct-menu panel">
                <div className="muted small ellipsis">{user.email}</div>
                <div className="small good" style={{ marginTop: 4 }}>
                  ● Cards synced to your account
                </div>
                <Link href="/account" className="acct-item" onClick={() => setMenu(false)}>
                  Account &amp; plan
                </Link>
                <button
                  className="acct-item"
                  onClick={async () => {
                    setMenu(false);
                    await signOut();
                    window.location.href = "/";
                  }}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        )}
        <Link href="/lister" className="btn small nav-cta">
          Scan<span className="hide-xs"> cards</span>
        </Link>
      </div>
    </nav>
  );
}
