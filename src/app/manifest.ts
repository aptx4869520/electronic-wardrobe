import type { MetadataRoute } from "next";

// The wardrobe-doors logo for installed and home-screen use (ADR 0033). The browser tab icon is
// app/icon.svg (with app/favicon.ico for older browsers) and iOS uses app/apple-icon.png.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Electronic Wardrobe",
    short_name: "Wardrobe",
    start_url: "/",
    display: "standalone",
    background_color: "#f1efe9",
    theme_color: "#f1efe9",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
