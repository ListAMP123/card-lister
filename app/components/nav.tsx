"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Inventory" },
  { href: "/pricing", label: "Pricing", hideSm: true },
];

export default function Nav() {
  const path = usePathname();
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
        <Link href="/lister" className="btn small">
          Scan cards
        </Link>
      </div>
    </nav>
  );
}
