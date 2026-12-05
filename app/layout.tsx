import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import { TouchFeel } from "@/components/touch-feel";
import "./globals.css";
import "./member-experience.css";
import "./theme-chrome.css";
import "./app-feel.css";

export const metadata: Metadata = {
  title: "Collab — Your Community. A Wider Business Network.",
  description:
    "Independent chambers and business organizations, connected through a shared network. Your community, your identity, and a wider world of connections.",
  icons: {
    icon: "/favicon-64.png",
    apple: "/apple-touch-icon.png"
  },
  // Opened from the home screen, run full-screen with a dark status bar, like an app.
  appleWebApp: {
    capable: true,
    title: "SBRA",
    statusBarStyle: "black-translucent"
  },
  formatDetection: { telephone: false, email: false, address: false }
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fjalla+One&family=Work+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <TouchFeel />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
