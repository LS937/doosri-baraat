import type { MetadataRoute } from "next";

// Web app manifest (LOGO-HANDOFF.md). The tab icons come from app/icon.svg,
// app/favicon.ico and app/apple-icon.png on their own.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Doosri Baraat",
    short_name: "Doosri Baraat",
    description: "Moves leftover wedding food to Chandigarh night shelters within the food-safety window.",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
