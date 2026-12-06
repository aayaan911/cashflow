import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/site";

/**
 * The install file (/manifest.webmanifest): with it, "Add to Home screen" on Android installs Cashflow as
 * an app with its own icon and window; a long press on the icon offers Quick add. Served without sign-in
 * (middleware) because the browser fetches it with no cookies.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME}: ${APP_TAGLINE}`,
    short_name: APP_NAME,
    description: "Where your money comes from, where it goes, and what is next.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#1D9E75",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      { name: "Quick add", short_name: "Add", url: "/add", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Transactions", url: "/transactions" }
    ]
  };
}
