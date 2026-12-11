import type { MetadataRoute } from "next";

/** Makes El Lamma installable, and is what the Android app (a Trusted Web Activity) is built from. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "El Lamma · اللمّة",
    short_name: "El Lamma",
    description: "Your community app: events, a neighbors marketplace, questions and trusted recommendations.",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0F5E57",
    lang: "ar",
    dir: "auto",
    categories: ["social", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
