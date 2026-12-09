import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlipSlab: snap your cards, list them fast",
  description: "Take photos of your trading cards and FlipSlab turns them into eBay-ready listings with price checks.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <Link href="/" className="logo">
              <span className="logo-mark" aria-hidden />
              FlipSlab
            </Link>
            <div className="nav-links">
              <Link href="/pricing" className="link">
                Pricing
              </Link>
              <Link href="/lister" className="btn small">
                Start listing
              </Link>
            </div>
          </nav>
          {children}
          <footer>
            <a href="/privacy" style={{ textDecoration: "underline" }}>Privacy</a> · © FlipSlab. Not affiliated with eBay, Nintendo, The Pokémon Company or Game Freak.
          </footer>
        </div>
      </body>
    </html>
  );
}
