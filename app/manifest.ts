import type { MetadataRoute } from "next";

// Lets people add FlipSlab to their phone's home screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FlipSlab",
    short_name: "FlipSlab",
    description: "Snap your cards, price them, and list them on eBay in seconds.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#07070c",
    theme_color: "#07070c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
