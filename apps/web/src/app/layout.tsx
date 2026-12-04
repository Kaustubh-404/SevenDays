import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { Providers } from "@/components/shell/Providers";
import { AppChrome } from "@/components/shell/AppChrome";
import { fontVariables } from "@/styles/fonts";
import "@/styles/globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Seven Days — Be kind. Rewind.", template: "%s · Seven Days" },
  description: "A cursed tape that only lifts when you text a friend you've lost touch with. Then The Haunt keeps you close.",
  applicationName: "Seven Days",
  openGraph: {
    type: "website",
    siteName: "Seven Days",
    title: "Seven Days",
    description: "A cursed tape whose only cure is texting a friend you've lost touch with.",
    images: [{ url: "/og/og-default.jpg", width: 1200, height: 630, type: "image/jpeg" }],
  },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
  },
  appleWebApp: { capable: true, title: "Seven Days", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#06080D",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const umami = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* Sets html.calm before first paint (no flash of glitch effects). Static file: no inline HTML injection. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- must run before first paint (FR-TAPE-005): it is 0.5 KB and cached */}
        <script nonce={nonce} src="/calm-init.js" />
      </head>
      <body className="min-h-dvh text-bone antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Providers>
          <AppChrome>{children}</AppChrome>
        </Providers>
        {umami ? (
          <Script nonce={nonce} src="https://cloud.umami.is/script.js" data-website-id={umami} strategy="afterInteractive" />
        ) : null}
      </body>
    </html>
  );
}
