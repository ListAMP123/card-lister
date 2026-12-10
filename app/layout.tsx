import type { Metadata, Viewport } from "next";
import Nav from "./components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FlipSlab: snap your cards, list them fast", template: "%s | FlipSlab" },
  description: "Take photos of your Pokémon cards and FlipSlab turns them into eBay listings with live price checks, inventory and profit tracking.",
  appleWebApp: { capable: true, title: "FlipSlab", statusBarStyle: "black" },
  openGraph: {
    title: "FlipSlab: snap your cards, list them fast",
    description: "Photograph your cards. FlipSlab reads them, prices them, and lists them on eBay.",
    siteName: "FlipSlab",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#07070c", colorScheme: "dark" };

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
