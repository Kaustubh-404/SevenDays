import type { MetadataRoute } from "next";

// PWA manifest. Icons (scripts/make-static-assets.tsx): the cassette slot with an amber rim light and a "7" label set
// in Shantell Sans, on the warm void; maskable keeps it inside the 80% safe zone; monochrome is alpha only.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Seven Days",
    short_name: "Seven Days",
    description: "A cursed tape that only lifts when you text someone you miss.",
    start_url: "/",
    display: "standalone",
    background_color: "#110C09",
    theme_color: "#110C09",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
    ],
  };
}
