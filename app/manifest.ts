import type { MetadataRoute } from "next";

/** Install metadata only. It names no one and holds nothing private. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Our Little World ❤️",
    short_name: "Our World",
    description: "A quiet corner of the universe.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#10080D",
    theme_color: "#10080D",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
