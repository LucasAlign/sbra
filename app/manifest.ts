import type { MetadataRoute } from "next";

export const dynamic = "force-static";

// Lets phones "Add to Home Screen" and open SBRA full-screen like an installed app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SBRA — Small Business Resource Association",
    short_name: "SBRA",
    description: "Your SBRA community: members, referrals, savings, events and business tools.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
