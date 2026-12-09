import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pokémon Card Lister",
  description: "Bulk-list Pokémon cards to eBay from photos",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
