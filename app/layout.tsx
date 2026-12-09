import type { Metadata } from "next";
import Nav from "./components/nav";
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
          <Nav />
          {children}
          <footer>
            <a href="/privacy" style={{ textDecoration: "underline" }}>
              Privacy
            </a>{" "}
            · © FlipSlab. Not affiliated with eBay, Nintendo, The Pokémon Company or Game Freak.
          </footer>
        </div>
      </body>
    </html>
  );
}
